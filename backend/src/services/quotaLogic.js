const path = require('path');
const crypto = require('crypto');
const SYSTEM_PARAMS = require('../config/systemParams');

/**
 * Pure domain logic for file validation, quota enforcement, deduplication,
 * version pruning, and share-link expiry. Kept pure so it is easy to test
 * and explain during evaluation.
 */

function validateFileType(filename, mimeType) {
  const ext = path.extname(filename || '').toLowerCase();
  if (!SYSTEM_PARAMS.ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: `File type "${ext || 'unknown'}" is not allowed. Only PDF, PNG, JPG, and DOCX files are accepted.`,
    };
  }
  const allowedMimes = SYSTEM_PARAMS.ALLOWED_MIME_TYPES[ext] || [];
  if (mimeType && !allowedMimes.includes(mimeType.toLowerCase())) {
    return {
      valid: false,
      error: `Invalid MIME type "${mimeType}" for extension "${ext}". Only PDF, PNG, JPG, and DOCX files are accepted.`,
    };
  }
  return { valid: true, ext };
}

function computeContentHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  const kb = bytes / 1024;
  if (kb >= 1) return `${kb.toFixed(2)} KB`;
  return `${bytes} B`;
}

/**
 * Checks whether an upload fits within the tenant's 15 MB quota.
 * If isDuplicate is true (same SHA-256 already stored for this tenant),
 * additionalBytes is 0 so identical files are counted once.
 */
function checkQuota(currentUsedBytes, fileSizeBytes, isDuplicate = false) {
  const quotaBytes = SYSTEM_PARAMS.QUOTA_BYTES;
  const additionalBytes = isDuplicate ? 0 : fileSizeBytes;
  const remainingBytes = Math.max(0, quotaBytes - currentUsedBytes);

  if (currentUsedBytes + additionalBytes > quotaBytes) {
    return {
      allowed: false,
      used_bytes: currentUsedBytes,
      quota_bytes: quotaBytes,
      remaining_bytes: remainingBytes,
      file_size_bytes: fileSizeBytes,
      error: `Storage quota exceeded. File size: ${formatBytes(fileSizeBytes)} (${fileSizeBytes.toLocaleString()} bytes). Used: ${formatBytes(currentUsedBytes)} (${currentUsedBytes.toLocaleString()} bytes) of ${SYSTEM_PARAMS.QUOTA_MB} MB (${quotaBytes.toLocaleString()} bytes). Remaining: ${formatBytes(remainingBytes)} (${remainingBytes.toLocaleString()} bytes).`,
    };
  }

  return {
    allowed: true,
    additional_bytes: additionalBytes,
    new_used_bytes: currentUsedBytes + additionalBytes,
    remaining_bytes: quotaBytes - (currentUsedBytes + additionalBytes),
  };
}

/**
 * Given versions sorted newest-first, returns the versions that exceed
 * MAX_VERSIONS_KEPT (3) and should be deleted automatically.
 */
function getVersionsToPrune(sortedNewestFirst) {
  if (sortedNewestFirst.length <= SYSTEM_PARAMS.MAX_VERSIONS_KEPT) {
    return [];
  }
  return sortedNewestFirst.slice(SYSTEM_PARAMS.MAX_VERSIONS_KEPT);
}

function isShareLinkExpired(expiresAt, now = new Date()) {
  return new Date(expiresAt).getTime() <= now.getTime();
}

module.exports = {
  validateFileType,
  computeContentHash,
  formatBytes,
  checkQuota,
  getVersionsToPrune,
  isShareLinkExpired,
};
