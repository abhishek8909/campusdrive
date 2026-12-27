const express = require('express');
const { supabase } = require('../config/supabase');
const { isShareLinkExpired } = require('../services/quotaLogic');
const { downloadFromObjectStorage, logActivity } = require('../services/storage');

const router = express.Router();

/**
 * GET /s/:token — Public expiring share link download.
 * Returns HTTP 410 Gone with a clear message once the 10-minute window expires.
 */
router.get('/:token', async (req, res) => {
  try {
    const { data: link } = await supabase
      .from('share_links')
      .select('id, file_id, tenant_id, expires_at')
      .eq('token', req.params.token)
      .maybeSingle();

    if (!link) {
      return res.status(404).json({
        error: 'Share link not found or the file has been deleted.',
      });
    }

    if (isShareLinkExpired(link.expires_at)) {
      return res.status(410).json({
        error: 'This share link has expired (links are valid for 10 minutes only).',
        expired_at: link.expires_at,
      });
    }

    const { data: file } = await supabase
      .from('files')
      .select('id, filename, mime_type, current_version_id')
      .eq('id', link.file_id)
      .eq('tenant_id', link.tenant_id)
      .maybeSingle();

    if (!file || !file.current_version_id) {
      return res.status(404).json({ error: 'Shared file is no longer available.' });
    }

    const { data: version } = await supabase
      .from('file_versions')
      .select('version_number, storage_objects(storage_path, mime_type)')
      .eq('id', file.current_version_id)
      .single();

    if (!version?.storage_objects) {
      return res.status(404).json({ error: 'Stored object not found.' });
    }

    const buffer = await downloadFromObjectStorage(version.storage_objects.storage_path);

    await logActivity({
      tenantId: link.tenant_id,
      userId: null,
      userName: 'Public Share Link',
      action: 'download',
      fileName: file.filename,
      details: `Downloaded v${version.version_number} via expiring share link`,
    });

    res.setHeader('Content-Type', version.storage_objects.mime_type || file.mime_type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(file.filename)}"`
    );
    return res.send(buffer);
  } catch (err) {
    console.error('[Share] download error:', err);
    return res.status(500).json({ error: 'Failed to serve shared file.' });
  }
});

module.exports = router;
