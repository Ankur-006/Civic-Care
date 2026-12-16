import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

let supabaseAdmin = null;
let supabasePublic = null;

if (env.supabaseUrl && env.supabaseServiceRoleKey) {
  supabaseAdmin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

if (env.supabaseUrl && env.supabaseAnonKey) {
  supabasePublic = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function isSupabaseConfigured() {
  return Boolean(supabaseAdmin);
}

export { supabaseAdmin, supabasePublic };

