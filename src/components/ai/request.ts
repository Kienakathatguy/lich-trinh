import type { AiPatchOp, Activity, Plan } from '@/lib/types';
import { byTime, day } from '@/lib/itinerary';
export type Apply = (next: Activity[], plan?: Partial<Plan>) => Promise<boolean>;
export const fallback =
  'Gợi ý chưa đối chiếu với nguồn web. Hãy kiểm tra địa chỉ, giờ mở cửa và giá trước khi đi.';
export async function request(kind: string, input: object, status?: (s: string) => void) {
  const response = await fetch('/api/ai/' + kind, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw Error((await response.json()).error);
  if (!status) return response.json();
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const events = buffer.split('\n\n');
      buffer = events.pop()!;
      for (const event of events) {
        const [type, line] = event.split('\n'),
          data = JSON.parse(line.slice(6));
        if (type === 'event: status') status(data);
        if (type === 'event: error') throw Error(data);
        if (type === 'event: draft') return data;
      }
    }
  } finally {
    await reader.cancel();
  }
  throw Error('Mất kết nối khi nhận lịch trình.');
}
export function describe(error: unknown) {
  return error instanceof Error && /[À-ỹ]/.test(error.message)
    ? error.message
    : 'Chưa nhận được gợi ý. Vui lòng thử lại.';
}
export function patch(rows: Activity[], ops: AiPatchOp[]) {
  const next = rows.slice();
  for (const op of ops) {
    if (op.op === 'add') {
      const same = next.filter((a) => day(a) === day(op.activity)).sort(byTime);
      const after = same.find((a) => a.start_time > op.activity.start_time);
      const pos = after ? next.indexOf(after) : next.length;
      next.splice(pos, 0, op.activity);
      continue;
    }
    const i = next.findIndex((a) => a.id === op.target_id);
    if (i < 0) throw Error('Lịch trình đã thay đổi.');
    const current = next[i];
    if (op.op === 'remove') next.splice(i, 1);
    if (op.op === 'update_time')
      next[i] = { ...current, start_time: op.start_time, end_time: op.end_time };
    if (op.op === 'replace')
      next[i] = {
        ...op.activity,
        id: current.id,
        travel_mode: current.travel_mode,
        sort_order: current.sort_order,
        updated_at: current.updated_at,
      };
  }
  return next.map((a, i) => (ops.some((op) => op.op === 'add') ? { ...a, sort_order: i } : a));
}
