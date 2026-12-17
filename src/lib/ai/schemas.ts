import 'server-only';
import { z } from 'zod';
import { activityBase, date, time, vibe, planSchema, activity } from '../types';
export const GenerateInputSchema = z
  .object({ planId: z.uuid(), brief: z.string().trim().min(1).max(2000), date, vibe })
  .strict();
export const RefineInputSchema = z
  .object({
    planId: z.uuid(),
    instruction: z.string().trim().min(1).max(1000),
    selectedDay: date.optional(),
  })
  .strict();
export const SwapInputSchema = z
  .object({
    planId: z.uuid(),
    activityId: z.uuid(),
    preference: z.enum(['cheaper', 'romantic', 'closer', 'any']).default('any'),
  })
  .strict();
export const AiActivitySchema = activityBase
  .extend({
    location_name: z.string().max(240),
    address: z.string().max(360),
    notes: z.string().max(1000),
  })
  .strict()
  .refine((a) => a.end_time > a.start_time);
export const AiDraftSchema = z
  .object({
    title: planSchema.shape.title,
    destination_name: z.string().trim().min(1).max(240),
    activities: AiActivitySchema.array().min(1).max(24),
  })
  .strict();
const target = { target_id: z.uuid(), reason: z.string().max(500) };
export const AiPatchOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), activity: AiActivitySchema }),
  z.object({ op: z.literal('replace'), ...target, activity: AiActivitySchema }),
  z.object({ op: z.literal('remove'), ...target }),
  z
    .object({ op: z.literal('update_time'), ...target, start_time: time, end_time: time })
    .refine((o) => o.end_time > o.start_time),
]);
export const changes = z.object({
  summary: z.string().max(500),
  ops: AiPatchOpSchema.array().min(1).max(24),
});
export const options = z.object({ alternatives: AiActivitySchema.array().min(3).max(8) });
export const verified = z.object({
  title: planSchema.shape.title,
  destination_name: z.string(),
  center_lat: planSchema.shape.center_lat,
  center_lng: planSchema.shape.center_lng,
  activities: activity.array().min(1).max(24),
  total: z.number(),
  targetBudget: z.number().nullable(),
  fallbackUsed: z.boolean(),
});
export const verifiedChanges = z.object({
  summary: z.string(),
  ops: z.array(
    z.discriminatedUnion('op', [
      z.object({ op: z.literal('add'), activity }),
      z.object({ op: z.literal('replace'), ...target, activity }),
      z.object({ op: z.literal('remove'), ...target }),
      z.object({ op: z.literal('update_time'), ...target, start_time: time, end_time: time }),
    ]),
  ),
  fallbackUsed: z.boolean(),
});
export const verifiedOptions = z.object({
  alternatives: activity.array().length(3),
  fallbackUsed: z.boolean(),
});
