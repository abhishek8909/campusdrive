const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'campusdrive-files';

if (!supabaseUrl || !supabaseKey) {
  console.warn(
    '[CampusDrive] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing. Set them in environment variables before handling requests.'
  );
}

const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder-key',
  {
    auth: { persistSession: false },
  }
);

module.exports = { supabase, STORAGE_BUCKET };
