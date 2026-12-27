/**
 * Seeds two ABES campus tenants and evaluator test accounts in Supabase.
 * Run once after applying supabase/schema.sql:
 *   npm run seed
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { supabase } = require('../src/config/supabase');

async function seedTenant({ tenantName, inviteCode, ownerName, email, password }) {
  const { data: existingUser } = await supabase
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existingUser) {
    console.log(`[Seed] User ${email} already exists — skipping.`);
    return;
  }

  const { data: tenant, error: tErr } = await supabase
    .from('tenants')
    .insert({ name: tenantName, invite_code: inviteCode })
    .select()
    .single();
  if (tErr) throw tErr;

  const passwordHash = await bcrypt.hash(password, 10);
  const { error: uErr } = await supabase.from('users').insert({
    tenant_id: tenant.id,
    name: ownerName,
    email,
    password_hash: passwordHash,
    role: 'owner',
  });
  if (uErr) throw uErr;

  await supabase.from('usage_snapshots').insert({
    tenant_id: tenant.id,
    used_bytes: 0,
  });

  console.log(`[Seed] Created tenant "${tenantName}" (invite: ${inviteCode}) -> ${email} / ${password}`);
}

async function main() {
  await seedTenant({
    tenantName: 'ABES Cloud Computing Club',
    inviteCode: 'ABES-CLOUD1',
    ownerName: 'Evaluator Owner',
    email: 'evaluator@abes.ac.in',
    password: 'CampusDrive2026!',
  });

  await seedTenant({
    tenantName: 'ABES Robotics Society',
    inviteCode: 'ABES-ROBO02',
    ownerName: 'Robotics Lead',
    email: 'robotics@abes.ac.in',
    password: 'CampusDrive2026!',
  });

  console.log('[Seed] Done! Ready for evaluation.');
}

main().catch((err) => {
  console.error('[Seed] Failed:', err.message);
  process.exit(1);
});
