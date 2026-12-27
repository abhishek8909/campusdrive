const express = require('express');
const { supabase } = require('../config/supabase');
const SYSTEM_PARAMS = require('../config/systemParams');
const { requireAuth } = require('../middleware/auth');
const { getTenantUsedBytes } = require('../services/storage');

const router = express.Router();

/**
 * GET /api/tenants/:id/usage
 * Strictly enforces tenant isolation: a user can only query their own tenant's usage.
 * Returns quota meter, deduplication savings, usage history (for chart), and activity log.
 */
router.get('/:id/usage', requireAuth, async (req, res) => {
  try {
    if (req.params.id !== req.user.tenantId) {
      return res.status(403).json({
        error: 'Forbidden: you cannot access another tenant’s usage or data.',
      });
    }

    const tenantId = req.user.tenantId;
    const usedBytes = await getTenantUsedBytes(tenantId);
    const quotaBytes = SYSTEM_PARAMS.QUOTA_BYTES;
    const remainingBytes = Math.max(0, quotaBytes - usedBytes);

    // Compute total logical size across all stored versions to show deduplication savings
    const { data: versions } = await supabase
      .from('file_versions')
      .select('size_bytes')
      .eq('tenant_id', tenantId);
    const logicalBytes = (versions || []).reduce((s, v) => s + Number(v.size_bytes), 0);
    const dedupSavedBytes = Math.max(0, logicalBytes - usedBytes);

    const { data: history } = await supabase
      .from('usage_snapshots')
      .select('used_bytes, recorded_at')
      .eq('tenant_id', tenantId)
      .order('recorded_at', { ascending: true })
      .limit(50);

    const { data: activity } = await supabase
      .from('activity_logs')
      .select('id, user_name, action, file_name, details, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(50);

    return res.json({
      tenant_id: tenantId,
      quota_bytes: quotaBytes,
      used_bytes: usedBytes,
      remaining_bytes: remainingBytes,
      percent_used: Number(((usedBytes / quotaBytes) * 100).toFixed(2)),
      logical_bytes: logicalBytes,
      dedup_saved_bytes: dedupSavedBytes,
      system_params: {
        quota_mb: SYSTEM_PARAMS.QUOTA_MB,
        share_link_expiry_minutes: SYSTEM_PARAMS.SHARE_LINK_EXPIRY_MINUTES,
        max_versions_kept: SYSTEM_PARAMS.MAX_VERSIONS_KEPT,
        allowed_extensions: SYSTEM_PARAMS.ALLOWED_EXTENSIONS,
      },
      history: history || [],
      activity: activity || [],
    });
  } catch (err) {
    console.error('[Tenants] usage error:', err);
    return res.status(500).json({ error: 'Failed to retrieve tenant usage.' });
  }
});

module.exports = router;
