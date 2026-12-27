const { supabase, STORAGE_BUCKET } = require('../config/supabase');

/**
 * Cloud Object Storage helpers (Supabase Storage).
 * Files are NEVER written to the app server's local disk.
 */

async function uploadToObjectStorage(storagePath, buffer, mimeType) {
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: mimeType,
      upsert: true,
    });
  if (error) {
    throw new Error(`Object storage upload failed: ${error.message}`);
  }
  return storagePath;
}

async function downloadFromObjectStorage(storagePath) {
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .download(storagePath);
  if (error) {
    throw new Error(`Object storage download failed: ${error.message}`);
  }
  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function deleteFromObjectStorage(storagePath) {
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .remove([storagePath]);
  if (error) {
    console.error(`[Storage] Failed to delete ${storagePath}:`, error.message);
  }
}

/**
 * Computes live tenant storage usage directly from unique stored objects
 * (ref_count > 0) so deduplicated blobs are counted once.
 */
async function getTenantUsedBytes(tenantId) {
  const { data, error } = await supabase
    .from('storage_objects')
    .select('size_bytes')
    .eq('tenant_id', tenantId)
    .gt('ref_count', 0);

  if (error) throw new Error(`Failed to compute usage: ${error.message}`);
  return (data || []).reduce((sum, row) => sum + Number(row.size_bytes), 0);
}

/**
 * Decrements ref_count for a storage object; deletes it from Supabase Storage
 * and DB immediately when no versions reference it anymore.
 */
async function releaseStorageObject(storageObjectId) {
  const { data: obj, error } = await supabase
    .from('storage_objects')
    .select('id, storage_path, ref_count')
    .eq('id', storageObjectId)
    .single();

  if (error || !obj) return;

  const nextRef = obj.ref_count - 1;
  if (nextRef <= 0) {
    await deleteFromObjectStorage(obj.storage_path);
    await supabase.from('storage_objects').delete().eq('id', obj.id);
  } else {
    await supabase
      .from('storage_objects')
      .update({ ref_count: nextRef })
      .eq('id', obj.id);
  }
}

async function recordUsageSnapshot(tenantId, usedBytes) {
  await supabase.from('usage_snapshots').insert({
    tenant_id: tenantId,
    used_bytes: usedBytes,
  });
}

async function logActivity({ tenantId, userId, userName, action, fileName, details }) {
  await supabase.from('activity_logs').insert({
    tenant_id: tenantId,
    user_id: userId || null,
    user_name: userName || 'External Share Link',
    action,
    file_name: fileName,
    details: details || null,
  });
}

module.exports = {
  uploadToObjectStorage,
  downloadFromObjectStorage,
  deleteFromObjectStorage,
  getTenantUsedBytes,
  releaseStorageObject,
  recordUsageSnapshot,
  logActivity,
};
