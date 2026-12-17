import 'server-only';
import { z } from 'zod';
import { authenticated, fail } from '../api';
import { readPlan } from '../supabase/data';
import { byOrder } from '../itinerary';
import { coords, type Activity, type Plan } from '../types';
import { distance, search } from '../geo/geocode';
import { limit } from './rateLimit';
import { generate, geminiEnabled } from './provider';
import { intent, verifyDraft, verifyStops } from './verifier';
import {
  GenerateInputSchema,
  RefineInputSchema,
  SwapInputSchema,
  AiDraftSchema,
  changes,
  options,
  verified,
  verifiedChanges,
  verifiedOptions,
} from './schemas';
const invalid = 'Không tạo được gợi ý phù hợp. Vui lòng thử lại với địa điểm và thời gian cụ thể hơn.';
function locationOf(a: Activity | undefined) {
  return a?.lat != null && a.lng !== null ? { lat: a.lat, lng: a.lng } : undefined;
}
async function centerOf(plan: Plan, name?: string) {
  if (plan.center_lat !== null && plan.center_lng !== null)
    return { lat: plan.center_lat, lng: plan.center_lng };
  const query = plan.destination_name || name;
  return query ? (await search(query))[0] : undefined;
}
export async function handler(req: Request, kind: 'generate' | 'refine' | 'swap') {
  const db = await authenticated();
  if (!db) return fail(401, 'Vui lòng đăng nhập.');
  const schema = { generate: GenerateInputSchema, refine: RefineInputSchema, swap: SwapInputSchema }[
    kind
  ];
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return fail(400, 'Yêu cầu không hợp lệ.');
  const params = input.data,
    id = params.planId;
  const access = await db.rpc('is_plan_editor', { p_plan_id: id });
  if (access.data !== true) return fail(403, 'Bạn cần quyền chỉnh sửa.');
  const state = await readPlan(db, id);
  if (!state) return fail(404, 'Không tìm thấy kế hoạch.');
  const { plan } = state,
    rows = state.activities.sort(byOrder);
  if (!geminiEnabled() && !process.env.GROQ_API_KEY)
    return fail(503, 'Chưa cấu hình dịch vụ AI.');
  const denied = await limit(db, kind);
  if (denied) return denied;
  const deadline = Date.now() + 51000;
  if ('brief' in params) {
    const stream = new ReadableStream({
      async start(controller) {
        const send = (type: string, payload: unknown) => {
          if (!req.signal.aborted)
            controller.enqueue(
              new TextEncoder().encode('event: ' + type + '\ndata: ' + JSON.stringify(payload) + '\n\n'),
            );
        };
        try {
          const goals = intent(params.brief, plan.destination_name);
          send('status', 'Đang xác định điểm đến…');
          const anchor = await centerOf(plan, goals.destination);
          const { data, sources, evidence, fallbackUsed } = await generate(
            'generate',
            { ...params, planId: undefined, goals, anchor },
            AiDraftSchema,
            (s) => send('status', s),
            deadline - 14000,
            plan.destination_name || goals.destination,
          );
          send('status', 'Đang xác minh vị trí trên bản đồ…');
          const named = data.destination_name.trim().toLowerCase();
          const confirmed =
            anchor ??
            (named && params.brief.toLowerCase().includes(named) && Date.now() + 5000 < deadline
              ? (await search(named))[0]
              : undefined);
          const draft = await verifyDraft(data, params.date, confirmed, sources, deadline, evidence);
          send('draft', verified.parse({ ...draft, targetBudget: goals.budget_vnd, fallbackUsed }));
        } catch (error) {
          console.warn('Itinerary generation failed', {
            kind: error instanceof Error ? error.name : 'Unknown',
            fields: error instanceof z.ZodError ? error.issues.map((issue) => issue.path) : [],
          });
          send('error', invalid);
        } finally {
          if (!req.signal.aborted) controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'private, no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    });
  }
  const stops = rows.map(
    ({ id, title, start_time, end_time, category, location_name, address, lat, lng, budget }) => ({
      id,
      title,
      start_time,
      end_time,
      category,
      location_name,
      address,
      lat,
      lng,
      budget,
    }),
  );
  try {
    const center =
      (await centerOf(plan)) ??
      locationOf(rows.find((r) => r.place_verified && r.category !== 'transport'));
    if ('instruction' in params) {
      const scoped = stops.filter(
        (s) => !params.selectedDay || s.start_time.startsWith(params.selectedDay),
      );
      const { data, sources, fallbackUsed } = await generate(
        'refine',
        {
          instruction: params.instruction,
          selectedDay: params.selectedDay,
          destination: plan.destination_name,
          center,
          activities: scoped,
        },
        changes,
        () => {},
        deadline - 12000,
      );
      const seen = new Set<string>();
      const ops = [];
      for (const op of data.ops) {
        if ('target_id' in op) {
          if (!scoped.some((s) => s.id === op.target_id) || seen.has(op.target_id))
            return fail(422, invalid);
          seen.add(op.target_id);
        }
        const start =
          'activity' in op ? op.activity.start_time : op.op === 'update_time' ? op.start_time : null;
        if (start && params.selectedDay && !start.startsWith(params.selectedDay))
          return fail(422, invalid);
        if ('activity' in op) {
          const [activity] = await verifyStops([op.activity], center, sources, deadline);
          ops.push({ ...op, activity });
        } else ops.push(op);
      }
      return Response.json(verifiedChanges.parse({ ops, summary: data.summary, fallbackUsed }));
    }
    const index = rows.findIndex((a) => a.id === params.activityId);
    if (index < 0) return fail(404, 'Không tìm thấy hoạt động.');
    const current = rows[index],
      near = locationOf(current) ?? locationOf(rows[index - 1]) ?? locationOf(rows[index + 1]) ?? center;
    if (!near) return fail(422, 'Chọn vị trí trên bản đồ trước khi tìm địa điểm gần đây.');
    const { data, sources, fallbackUsed } = await generate(
      'swap',
      {
        preference: params.preference,
        near: coords.parse(near),
        stop: stops[index],
        neighbors: [stops[index - 1], stops[index + 1]],
      },
      options,
      () => {},
      deadline - 15000,
    );
    const accepted: Activity[] = [];
    const names = new Set([current.location_name.trim().toLowerCase()]);
    for (const item of data.alternatives) {
      const name = item.location_name.trim().toLowerCase();
      if (
        !name ||
        names.has(name) ||
        item.category !== current.category ||
        (params.preference === 'cheaper' && item.budget >= current.budget)
      )
        continue;
      const [a] = await verifyStops([item], near, sources, deadline);
      const point = locationOf(a);
      if (
        !point ||
        distance(near, point) > 3 ||
        (center && a.category !== 'transport' && distance(center, point) > 80)
      )
        continue;
      if (accepted.some((b) => b.lat === a.lat && b.lng === a.lng)) continue;
      accepted.push({ ...a, start_time: current.start_time, end_time: current.end_time });
      names.add(name);
      if (accepted.length === 3) break;
    }
    if (accepted.length !== 3)
      return fail(422, 'Chưa tìm đủ ba địa điểm phù hợp trong bán kính 3 km. Hãy thử tiêu chí khác.');
    return Response.json(verifiedOptions.parse({ alternatives: accepted, fallbackUsed }));
  } catch {
    return fail(502, invalid);
  }
}
