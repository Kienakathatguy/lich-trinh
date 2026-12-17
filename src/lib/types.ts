import { z } from 'zod';
export const vibe = z.enum(['travel', 'date']);
export type Vibe = z.infer<typeof vibe>;
export const labels = { travel: 'Du lịch', date: 'Hẹn hò' };
export const categories = {
  food: '🍽️ Ăn uống',
  sightseeing: '🗺️ Tham quan',
  activity: '🏃 Hoạt động',
  transport: '🚗 Di chuyển',
  relax: '☕ Thư giãn',
};
export const category = z.enum(['food', 'sightseeing', 'activity', 'transport', 'relax']);
export const date = z.iso.date();
export const time = z.iso.datetime({ local: true, precision: -1 }).refine((v) => v.length === 16);
export const link = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(4096)]);
export const coords = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export const place = coords.extend({ name: z.string(), address: z.string() });
export type GeoPlace = z.infer<typeof place>;
export const planFields = 'id,title,vibe,start_date,destination_name,center_lat,center_lng';
export const planSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(160),
  vibe,
  start_date: date,
  destination_name: z.string().nullable(),
  center_lat: coords.shape.lat.nullable(),
  center_lng: coords.shape.lng.nullable(),
});
export type Plan = z.infer<typeof planSchema>;
export const activityBase = z.object({
  title: planSchema.shape.title,
  start_time: time,
  end_time: time,
  category,
  budget: z.int().min(0).max(2147483647),
  location_name: z.string(),
  address: z.string(),
  notes: z.string(),
  source_url: link.default(''),
});
export const activity = activityBase
  .extend({
    id: z.uuid(),
    lat: coords.shape.lat.nullable(),
    lng: coords.shape.lng.nullable(),
    place_verified: z.boolean(),
    booking_url: link,
    reservation_code: z.string().default(''),
    travel_mode: z.enum(['driving', 'walking', 'motorbike']),
    travel_minutes_from_prev: z.number().nullable(),
    travel_distance_km: z.number().nullable(),
    sort_order: z.int(),
    updated_at: z.string().optional(),
  })
  .refine((a) => a.start_time < a.end_time);
export type Activity = z.infer<typeof activity>;
export function newStop(): Activity {
  return {
    id: crypto.randomUUID(),
    title: '',
    start_time: '',
    end_time: '',
    category: 'activity',
    budget: 0,
    location_name: '',
    address: '',
    lat: null,
    lng: null,
    place_verified: false,
    booking_url: '',
    source_url: '',
    reservation_code: '',
    notes: '',
    travel_mode: 'driving',
    travel_minutes_from_prev: null,
    travel_distance_km: null,
    sort_order: 0,
  };
}
export const checkSchema = z.object({
  id: z.uuid(),
  section: z.string(),
  label: z.string(),
  is_checked: z.boolean(),
  sort_order: z.number(),
});
export type ChecklistItem = z.infer<typeof checkSchema>;
export interface PlanMember {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
}
export const snapshot = z.object({
  plan: planSchema,
  activities: z.array(activity),
  checklist_items: z.array(checkSchema),
});
export type Snapshot = z.infer<typeof snapshot>;
export const token = z.string().regex(/^[a-zA-Z0-9_-]{16,100}$/);
export const safeNext = (path: unknown) =>
  typeof path === 'string' && /^\/(invite|share|plans)\/[\w-]+$/.test(path) ? path : '/';
export type AiDraft = z.infer<typeof import('./ai/schemas').verified>;
export type AiChanges = z.infer<typeof import('./ai/schemas').verifiedChanges>;
export type AiPatchOp = AiChanges['ops'][number];
export type AiOptions = z.infer<typeof import('./ai/schemas').verifiedOptions>;
