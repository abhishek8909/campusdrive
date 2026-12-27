const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { supabase } = require('../config/supabase');
const { signToken, requireAuth } = require('../middleware/auth');
const { recordUsageSnapshot } = require('../services/storage');

const router = express.Router();

function generateInviteCode() {
  return 'ABES-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

// POST /api/auth/signup-tenant — Create a new tenant (club/department) & owner user
router.post('/signup-tenant', async (req, res) => {
  try {
    const { tenantName, name, email, password } = req.body || {};
    if (!tenantName?.trim() || !name?.trim() || !email?.trim() || !password || password.length < 6) {
      return res.status(400).json({
        error: 'Tenant name, your name, email, and a password (min 6 characters) are required.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const inviteCode = generateInviteCode();
    const { data: tenant, error: tenantErr } = await supabase
      .from('tenants')
      .insert({ name: tenantName.trim(), invite_code: inviteCode })
      .select()
      .single();

    if (tenantErr) throw tenantErr;

    const passwordHash = await bcrypt.hash(password, 10);
    const { data: user, error: userErr } = await supabase
      .from('users')
      .insert({
        tenant_id: tenant.id,
        name: name.trim(),
        email: normalizedEmail,
        password_hash: passwordHash,
        role: 'owner',
      })
      .select('id, tenant_id, name, email, role')
      .single();

    if (userErr) throw userErr;

    await recordUsageSnapshot(tenant.id, 0);

    const token = signToken({
      userId: user.id,
      tenantId: tenant.id,
      tenantName: tenant.name,
      role: user.role,
      name: user.name,
      email: user.email,
    });

    return res.status(201).json({
      token,
      user: { ...user, tenantName: tenant.name, inviteCode: tenant.invite_code },
    });
  } catch (err) {
    console.error('[Auth] signup-tenant error:', err);
    return res.status(500).json({ error: 'Failed to create tenant account.' });
  }
});

// POST /api/auth/join-tenant — Join an existing tenant as a member using invite code
router.post('/join-tenant', async (req, res) => {
  try {
    const { inviteCode, name, email, password } = req.body || {};
    if (!inviteCode?.trim() || !name?.trim() || !email?.trim() || !password || password.length < 6) {
      return res.status(400).json({
        error: 'Invite code, your name, email, and a password (min 6 characters) are required.',
      });
    }

    const { data: tenant, error: tenantErr } = await supabase
      .from('tenants')
      .select('id, name, invite_code')
      .eq('invite_code', inviteCode.trim().toUpperCase())
      .maybeSingle();

    if (tenantErr || !tenant) {
      return res.status(404).json({ error: 'Invalid invite code. Check with your club or department owner.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { data: user, error: userErr } = await supabase
      .from('users')
      .insert({
        tenant_id: tenant.id,
        name: name.trim(),
        email: normalizedEmail,
        password_hash: passwordHash,
        role: 'member',
      })
      .select('id, tenant_id, name, email, role')
      .single();

    if (userErr) throw userErr;

    const token = signToken({
      userId: user.id,
      tenantId: tenant.id,
      tenantName: tenant.name,
      role: user.role,
      name: user.name,
      email: user.email,
    });

    return res.status(201).json({
      token,
      user: { ...user, tenantName: tenant.name, inviteCode: tenant.invite_code },
    });
  } catch (err) {
    console.error('[Auth] join-tenant error:', err);
    return res.status(500).json({ error: 'Failed to join tenant.' });
  }
});

// POST /api/auth/login — Authenticate existing owner or member
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const { data: user } = await supabase
      .from('users')
      .select('id, tenant_id, name, email, role, password_hash, tenants(name, invite_code)')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const tenantName = user.tenants?.name || 'Workspace';
    const inviteCode = user.tenants?.invite_code || '';

    const token = signToken({
      userId: user.id,
      tenantId: user.tenant_id,
      tenantName,
      role: user.role,
      name: user.name,
      email: user.email,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        tenant_id: user.tenant_id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantName,
        inviteCode,
      },
    });
  } catch (err) {
    console.error('[Auth] login error:', err);
    return res.status(500).json({ error: 'Login failed.' });
  }
});

// GET /api/auth/me — Current authenticated user & tenant profile
router.get('/me', requireAuth, async (req, res) => {
  try {
    const { data: tenant } = await supabase
      .from('tenants')
      .select('id, name, invite_code')
      .eq('id', req.user.tenantId)
      .single();

    return res.json({
      user: {
        id: req.user.userId,
        tenant_id: req.user.tenantId,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        tenantName: tenant?.name || req.user.tenantName,
        inviteCode: tenant?.invite_code || '',
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

module.exports = router;
