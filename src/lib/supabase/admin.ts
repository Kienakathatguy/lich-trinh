import 'server-only';
import { createClient } from '@supabase/supabase-js';
export async function healthCheck() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.from('plans').select('id', { count: 'exact', head: true }).limit(1);
  return !error;
}
