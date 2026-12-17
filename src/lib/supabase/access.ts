import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function plannerUser(db: SupabaseClient) {
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data, error } = await db.rpc('planner_uid');
  return !error && data === user.id ? user : null;
}
