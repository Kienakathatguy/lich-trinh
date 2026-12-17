import type { SupabaseClient } from '@supabase/supabase-js';
import { snapshot, planFields } from '../types';
export async function readPlan(db: SupabaseClient, id: string) {
  const { data, error } = await db
    .from('plans')
    .select(`${planFields},activities(*),checklist_items(*)`)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const result = snapshot.parse({
    plan: data,
    activities: data.activities,
    checklist_items: data.checklist_items,
  });
  result.checklist_items.sort((a, b) => a.sort_order - b.sort_order);
  return result;
}
