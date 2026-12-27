const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const { supabase } = require('../config/supabase');
const SYSTEM_PARAMS = require('../config/systemParams');
const { requireAuth } = require('../middleware/auth');
const {
  validateFileType,
  computeContentHash,
  checkQuota,
  getVersionsToPrune,
  formatBytes,
} = require('../services/quotaLogic');
const {
  uploadToObjectStorage,
  downloadFromObjectStorage,
  getTenantUsedBytes,
  releaseStorageObject,
  recordUsageSnapshot,
  logActivity,
} = require('../services/storage');
const { analyzePdf } = require('../services/aiTagger');

const router = express.Router();

// Stateless in-memory upload buffer — NEVER writes uploaded files to local disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: SYSTEM_PARAMS.QUOTA_BYTES + 1024 * 1024 },
});

// GET /api/files — List all files belonging ONLY to the authenticated user's tenant
router.get('/', requireAuth, async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { data: files, error } = await supabase
      .from('files')
      .select(`
        id,
        filename,
        mime_type,
        current_version_id,
        ai_tags,
        ai_summary,
        created_at,
        updated_at,
        file_versions (
          id,
          version_number,
          size_bytes,
          is_deduplicated,
          uploaded_by_name,
          created_at
        )
      `)
      .eq('tenant_id', tenantId)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    const formatted = (files || []).map((file) => {
      const versions = (file.file_versions || []).sort(
        (a, b) => b.version_number - a.version_number
      );
      const current =
        versions.find((v) => v.id === file.current_version_id) || versions[0] || null;
      return {
        id: file.id,
        filename: file.filename,
        mime_type: file.mime_type,
        current_version: current,
        version_count: versions.length,
        ai_tags: file.ai_tags || [],
        ai_summary: file.ai_summary || null,
        updated_at: file.updated_at,
        created_at: file.created_at,
      };
    });

    return res.json({ files: formatted });
  } catch (err) {
    console.error('[Files] list error:', err);
    return res.status(500).json({ error: 'Failed to list files.' });
  }
});

// POST /api/files — Upload a file (or create a new version if filename already exists)
router.post('/', requireAuth, (req, res) => {
  upload.single('file')(req, res, async (multerErr) => {
    if (multerErr) {
      return res.status(400).json({ error: multerErr.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded. Attach a file in the "file" field.' });
    }

    try {
      const tenantId = req.user.tenantId;
      const filename = req.file.originalname.trim();
      const mimeType = req.file.mimetype;
      const buffer = req.file.buffer;
      const fileSize = req.file.size;

      // 1. Validate allowed file types (PDF, PNG, JPG, DOCX)
      const typeCheck = validateFileType(filename, mimeType);
      if (!typeCheck.valid) {
        return res.status(400).json({ error: typeCheck.error });
      }

      // 2. Compute SHA-256 content hash for per-tenant deduplication
      const contentHash = computeContentHash(buffer);
      const { data: existingObj } = await supabase
        .from('storage_objects')
        .select('id, storage_path, size_bytes, ref_count')
        .eq('tenant_id', tenantId)
        .eq('content_hash', contentHash)
        .gt('ref_count', 0)
        .maybeSingle();

      const isDuplicate = Boolean(existingObj);

      // 3. Enforce 15 MB per-tenant quota with exact numbers
      const currentUsed = await getTenantUsedBytes(tenantId);
      const quotaCheck = checkQuota(currentUsed, fileSize, isDuplicate);
      if (!quotaCheck.allowed) {
        return res.status(413).json({
          error: quotaCheck.error,
          quota: {
            file_size_bytes: quotaCheck.file_size_bytes,
            used_bytes: quotaCheck.used_bytes,
            quota_bytes: quotaCheck.quota_bytes,
            remaining_bytes: quotaCheck.remaining_bytes,
          },
        });
      }

      // 4. Store in Supabase Object Storage only if this content hash is new
      let storageObjectId;
      if (isDuplicate) {
        storageObjectId = existingObj.id;
        await supabase
          .from('storage_objects')
          .update({ ref_count: existingObj.ref_count + 1 })
          .eq('id', existingObj.id);
      } else {
        const storagePath = `${tenantId}/${contentHash}${typeCheck.ext}`;
        await uploadToObjectStorage(storagePath, buffer, mimeType);
        const { data: newObj, error: objErr } = await supabase
          .from('storage_objects')
          .insert({
            tenant_id: tenantId,
            content_hash: contentHash,
            storage_path: storagePath,
            size_bytes: fileSize,
            mime_type: mimeType,
            ref_count: 1,
          })
          .select('id')
          .single();
        if (objErr) throw objErr;
        storageObjectId = newObj.id;
      }

      // 5. Optional AI bonus: auto-tag & summarize PDFs
      let aiTags = [];
      let aiSummary = null;
      if (typeCheck.ext === '.pdf') {
        const aiResult = await analyzePdf(buffer, filename);
        aiTags = aiResult.tags;
        aiSummary = aiResult.summary;
      }

      // 6. Create or version the logical file row
      const { data: existingFile } = await supabase
        .from('files')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('filename', filename)
        .maybeSingle();

      let fileId;
      let nextVersionNumber = 1;

      if (existingFile) {
        fileId = existingFile.id;
        const { data: latestVersions } = await supabase
          .from('file_versions')
          .select('version_number')
          .eq('file_id', fileId)
          .order('version_number', { ascending: false })
          .limit(1);
        nextVersionNumber = (latestVersions?.[0]?.version_number || 0) + 1;
      } else {
        const { data: createdFile, error: fileErr } = await supabase
          .from('files')
          .insert({
            tenant_id: tenantId,
            filename,
            mime_type: mimeType,
            ai_tags: aiTags,
            ai_summary: aiSummary,
            created_by: req.user.userId,
          })
          .select('id')
          .single();
        if (fileErr) throw fileErr;
        fileId = createdFile.id;
      }

      // 7. Insert new file version
      const { data: version, error: verErr } = await supabase
        .from('file_versions')
        .insert({
          file_id: fileId,
          tenant_id: tenantId,
          version_number: nextVersionNumber,
          storage_object_id: storageObjectId,
          size_bytes: fileSize,
          is_deduplicated: isDuplicate,
          uploaded_by: req.user.userId,
          uploaded_by_name: req.user.name,
        })
        .select()
        .single();
      if (verErr) throw verErr;

      // Update file's current_version_id and AI metadata
      const fileUpdate = {
        current_version_id: version.id,
        updated_at: new Date().toISOString(),
      };
      if (typeCheck.ext === '.pdf') {
        fileUpdate.ai_tags = aiTags;
        fileUpdate.ai_summary = aiSummary;
      }
      await supabase.from('files').update(fileUpdate).eq('id', fileId);

      // 8. Prune older versions beyond MAX_VERSIONS_KEPT (3)
      const { data: allVersions } = await supabase
        .from('file_versions')
        .select('id, version_number, storage_object_id')
        .eq('file_id', fileId)
        .order('version_number', { ascending: false });

      const toPrune = getVersionsToPrune(allVersions || []);
      for (const oldVer of toPrune) {
        await supabase.from('file_versions').delete().eq('id', oldVer.id);
        await releaseStorageObject(oldVer.storage_object_id);
      }

      // 9. Log activity & record usage snapshot
      const updatedUsedBytes = await getTenantUsedBytes(tenantId);
      await recordUsageSnapshot(tenantId, updatedUsedBytes);
      await logActivity({
        tenantId,
        userId: req.user.userId,
        userName: req.user.name,
        action: 'upload',
        fileName: filename,
        details: `v${nextVersionNumber} (${formatBytes(fileSize)})${
          isDuplicate ? ' · deduplicated (0 extra bytes)' : ''
        }${toPrune.length ? ` · pruned ${toPrune.length} old version(s)` : ''}`,
      });

      return res.status(201).json({
        message: isDuplicate
          ? `Uploaded "${filename}" (v${nextVersionNumber}) — deduplicated! Stored once and counted once.`
          : `Uploaded "${filename}" (v${nextVersionNumber}) to cloud object storage.`,
        file: {
          id: fileId,
          filename,
          version_number: nextVersionNumber,
          size_bytes: fileSize,
          is_deduplicated: isDuplicate,
          ai_tags: aiTags,
          ai_summary: aiSummary,
        },
        quota: {
          used_bytes: updatedUsedBytes,
          quota_bytes: SYSTEM_PARAMS.QUOTA_BYTES,
          remaining_bytes: Math.max(0, SYSTEM_PARAMS.QUOTA_BYTES - updatedUsedBytes),
        },
      });
    } catch (err) {
      console.error('[Files] upload error:', err);
      return res.status(500).json({ error: err.message || 'Upload failed.' });
    }
  });
});

// GET /api/files/:id/download — Tenant-isolated download (or inline preview with ?preview=1)
router.get('/:id/download', requireAuth, async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { data: file } = await supabase
      .from('files')
      .select('id, filename, mime_type, current_version_id')
      .eq('id', req.params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!file) {
      return res.status(404).json({
        error: 'File not found in your tenant workspace (cross-tenant access is blocked).',
      });
    }

    const versionId = req.query.versionId || file.current_version_id;
    const { data: version } = await supabase
      .from('file_versions')
      .select('id, version_number, storage_objects(storage_path, mime_type)')
      .eq('id', versionId)
      .eq('file_id', file.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!version || !version.storage_objects) {
      return res.status(404).json({ error: 'File version not found.' });
    }

    const buffer = await downloadFromObjectStorage(version.storage_objects.storage_path);
    const isPreview = req.query.preview === '1';

    if (!isPreview) {
      await logActivity({
        tenantId,
        userId: req.user.userId,
        userName: req.user.name,
        action: 'download',
        fileName: file.filename,
        details: `Downloaded v${version.version_number}`,
      });
    }

    res.setHeader('Content-Type', version.storage_objects.mime_type || file.mime_type);
    res.setHeader(
      'Content-Disposition',
      `${isPreview ? 'inline' : 'attachment'}; filename="${encodeURIComponent(file.filename)}"`
    );
    return res.send(buffer);
  } catch (err) {
    console.error('[Files] download error:', err);
    return res.status(500).json({ error: 'Failed to download file.' });
  }
});

// GET /api/files/:id/versions — View kept versions (max 3) for a tenant's file
router.get('/:id/versions', requireAuth, async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { data: file } = await supabase
      .from('files')
      .select('id, filename, current_version_id')
      .eq('id', req.params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!file) {
      return res.status(404).json({ error: 'File not found in your tenant workspace.' });
    }

    const { data: versions, error } = await supabase
      .from('file_versions')
      .select('id, version_number, size_bytes, is_deduplicated, uploaded_by_name, created_at')
      .eq('file_id', file.id)
      .eq('tenant_id', tenantId)
      .order('version_number', { ascending: false });

    if (error) throw error;

    return res.json({
      file_id: file.id,
      filename: file.filename,
      current_version_id: file.current_version_id,
      max_versions_kept: SYSTEM_PARAMS.MAX_VERSIONS_KEPT,
      versions: versions || [],
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load versions.' });
  }
});

// POST /api/files/:id/versions/:versionId/restore — Restore an older version
router.post('/:id/versions/:versionId/restore', requireAuth, async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { data: file } = await supabase
      .from('files')
      .select('id, filename')
      .eq('id', req.params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!file) {
      return res.status(404).json({ error: 'File not found in your tenant workspace.' });
    }

    const { data: targetVersion } = await supabase
      .from('file_versions')
      .select('id, version_number')
      .eq('id', req.params.versionId)
      .eq('file_id', file.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!targetVersion) {
      return res.status(404).json({ error: 'Version not found.' });
    }

    await supabase
      .from('files')
      .update({
        current_version_id: targetVersion.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', file.id)
      .eq('tenant_id', tenantId);

    await logActivity({
      tenantId,
      userId: req.user.userId,
      userName: req.user.name,
      action: 'restore',
      fileName: file.filename,
      details: `Restored v${targetVersion.version_number} as active version`,
    });

    return res.json({
      message: `Restored "${file.filename}" to version v${targetVersion.version_number}.`,
      current_version_id: targetVersion.id,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to restore version.' });
  }
});

// POST /api/files/:id/share — Create a 10-minute expiring share link
router.post('/:id/share', requireAuth, async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { data: file } = await supabase
      .from('files')
      .select('id, filename')
      .eq('id', req.params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!file) {
      return res.status(404).json({ error: 'File not found in your tenant workspace.' });
    }

    const token = crypto.randomBytes(18).toString('base64url');
    const expiresAt = new Date(
      Date.now() + SYSTEM_PARAMS.SHARE_LINK_EXPIRY_MINUTES * 60 * 1000
    ).toISOString();

    const { error } = await supabase.from('share_links').insert({
      file_id: file.id,
      tenant_id: tenantId,
      token,
      expires_at: expiresAt,
      created_by: req.user.userId,
    });
    if (error) throw error;

    await logActivity({
      tenantId,
      userId: req.user.userId,
      userName: req.user.name,
      action: 'share',
      fileName: file.filename,
      details: `Created ${SYSTEM_PARAMS.SHARE_LINK_EXPIRY_MINUTES}-min expiring link`,
    });

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    return res.status(201).json({
      token,
      share_url: `${baseUrl}/s/${token}`,
      expires_at: expiresAt,
      expires_in_minutes: SYSTEM_PARAMS.SHARE_LINK_EXPIRY_MINUTES,
    });
  } catch (err) {
    console.error('[Files] share error:', err);
    return res.status(500).json({ error: 'Failed to create share link.' });
  }
});

// DELETE /api/files/:id — Delete file & all its versions, freeing cloud storage immediately
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { data: file } = await supabase
      .from('files')
      .select('id, filename')
      .eq('id', req.params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!file) {
      return res.status(404).json({ error: 'File not found in your tenant workspace.' });
    }

    const { data: versions } = await supabase
      .from('file_versions')
      .select('id, storage_object_id')
      .eq('file_id', file.id)
      .eq('tenant_id', tenantId);

    // Clear current_version_id before cascading file deletion
    await supabase
      .from('files')
      .update({ current_version_id: null })
      .eq('id', file.id)
      .eq('tenant_id', tenantId);

    await supabase.from('files').delete().eq('id', file.id).eq('tenant_id', tenantId);

    // Release storage objects (deletes from Supabase Storage when ref_count hits 0)
    for (const ver of versions || []) {
      await releaseStorageObject(ver.storage_object_id);
    }

    const updatedUsedBytes = await getTenantUsedBytes(tenantId);
    await recordUsageSnapshot(tenantId, updatedUsedBytes);
    await logActivity({
      tenantId,
      userId: req.user.userId,
      userName: req.user.name,
      action: 'delete',
      fileName: file.filename,
      details: `Deleted file and ${versions?.length || 0} version(s); freed quota immediately`,
    });

    return res.json({
      message: `Deleted "${file.filename}". Storage space freed immediately.`,
      quota: {
        used_bytes: updatedUsedBytes,
        quota_bytes: SYSTEM_PARAMS.QUOTA_BYTES,
        remaining_bytes: Math.max(0, SYSTEM_PARAMS.QUOTA_BYTES - updatedUsedBytes),
      },
    });
  } catch (err) {
    console.error('[Files] delete error:', err);
    return res.status(500).json({ error: 'Failed to delete file.' });
  }
});

module.exports = router;
