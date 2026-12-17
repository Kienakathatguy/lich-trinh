import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail } from '../api';
export async function limit(db: SupabaseClient, action: string) {
  const { data, error } = await db.rpc('consume_ai_quota', { p_action: action });
  if (error) return fail(503, 'Không thể kiểm tra hạn mức.');
  if (data !== true) return fail(429, 'Đã hết lượt AI trong giờ này. Vui lòng thử lại sau.');
}
