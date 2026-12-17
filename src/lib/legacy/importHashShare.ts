import { activity, category, date, newStop, time, vibe } from '../types';
import { z } from 'zod';
const local = z
  .string()
  .transform((s) => s.slice(0, 16))
  .pipe(time);
const old = z.object({
  title: z.string().trim().max(160).catch(''),
  date: date.catch(''),
  vibe: vibe.catch('travel'),
  activities: z.array(
    z.object({
      title: z.string(),
      start: local,
      end: local,
      category: category.catch('activity'),
      budget: z.coerce.number().min(0).transform(Math.round).catch(0),
      location: z.string().catch(''),
      notes: z.string().catch(''),
    }),
  ),
});
export function importHashShare(hash: string) {
  if (!hash.startsWith('#share=') || hash.length > 2000000) throw Error('Liên kết không hợp lệ');
  const data = old.parse(
    JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(
        Uint8Array.from(atob(hash.slice(7)), (c) => c.charCodeAt(0)),
      ),
    ),
  );
  const rows = data.activities.map((a, i) =>
    activity.parse({
      ...newStop(),
      title: a.title,
      start_time: a.start,
      end_time: a.end,
      category: a.category,
      budget: a.budget,
      location_name: a.location,
      notes: a.notes,
      sort_order: i,
    }),
  );
  return {
    p_title: data.title || 'Kế hoạch của tôi',
    p_start: data.date || rows[0]?.start_time.slice(0, 10) || new Date().toISOString().slice(0, 10),
    p_vibe: data.vibe,
    p_rows: rows,
  };
}
