import type { Activity, ChecklistItem, Plan } from './types';
export const money = (n: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(n);
export const stamp = (v: string) => Date.parse(v + (v.length === 10 ? 'T00:00' : '') + 'Z');
export const shift = (v: string, minutes: number) =>
  new Date(stamp(v) + minutes * 60000).toISOString().slice(0, 16);
export const shortDate = (v: string) => v.slice(8, 10) + '/' + v.slice(5, 7);
export const day = (a: Activity) => a.start_time.slice(0, 10);
export const isOvernight = (a: Activity) => a.end_time.slice(0, 10) > day(a);
export const byTime = (a: Activity, b: Activity) => a.start_time.localeCompare(b.start_time);
export const byOrder = (a: Activity, b: Activity) =>
  day(a).localeCompare(day(b)) || a.sort_order - b.sort_order || byTime(a, b);
export function groupActivitiesByDay(rows: Activity[], first: string) {
  const groups = new Map<string, Activity[]>([[first, []]]);
  for (const row of [...rows].sort(byOrder)) {
    const date = day(row);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date)!.push(row);
  }
  return [...groups.keys()].sort().map((date) => {
    const n = 1 + (stamp(date) - stamp(first)) / 86400000;
    return {
      date,
      label: (n > 0 ? 'Ngày ' + n + ' ' : '') + '(' + shortDate(date) + ')',
      activities: groups.get(date)!,
    };
  });
}
export function formatActivityTime(a: Activity) {
  const diff = (stamp(a.end_time.slice(0, 10)) - stamp(day(a))) / 86400000;
  const start = a.start_time.slice(11),
    end = a.end_time.slice(11);
  return diff > 1
    ? start + ' (' + shortDate(a.start_time) + ') – ' + end + ' (' + shortDate(a.end_time) + ')'
    : start + ' – ' + end + (diff ? ' (+1)' : '');
}
export function detectOverlaps(rows: Activity[]) {
  const overlaps = new Set<string>();
  let latest: Activity | undefined;
  for (const a of [...rows].sort(byTime)) {
    if (latest && latest.end_time > a.start_time) {
      overlaps.add(a.id);
      overlaps.add(latest.id);
    }
    if (!latest || latest.end_time < a.end_time) latest = a;
  }
  return overlaps;
}
export function reorderWithinDay(rows: Activity[], from: number, to: number) {
  const copy = rows.slice();
  copy.splice(to, 0, ...copy.splice(from, 1));
  return {
    reordered: copy.map((a, sort_order) => ({ ...a, sort_order })),
    hasTimeInversion: copy.some((a, i) => i > 0 && a.start_time < copy[i - 1].end_time),
  };
}
export function moveDay(a: Activity, date: string) {
  const start_time = date + a.start_time.slice(10);
  return {
    ...a,
    start_time,
    end_time: shift(a.end_time, (stamp(start_time) - stamp(a.start_time)) / 60000),
  };
}
export function autoReflowTimes(rows: Activity[]) {
  const out: Activity[] = [];
  for (const a of rows) {
    const prev = out.at(-1);
    const start_time = prev ? shift(prev.end_time, a.travel_minutes_from_prev || 15) : a.start_time;
    out.push({
      ...a,
      start_time,
      end_time: shift(start_time, (stamp(a.end_time) - stamp(a.start_time)) / 60000),
    });
  }
  return out;
}
export function exportPlanToMarkdown(plan: Plan, rows: Activity[], list: ChecklistItem[]) {
  const lines = ['# ' + plan.title, plan.start_date, plan.destination_name || ''];
  for (const group of groupActivitiesByDay(rows, plan.start_date)) {
    lines.push('', '## ' + group.label);
    for (const a of group.activities)
      lines.push(
        '',
        '### ' + formatActivityTime(a) + ' · ' + a.title,
        [a.location_name, a.address, money(a.budget)].filter(Boolean).join(' · '),
        ...[a.notes, a.booking_url, a.reservation_code, a.source_url].filter(Boolean),
      );
  }
  lines.push(
    '',
    '**Tổng chi phí** ' + money(rows.reduce((n, a) => n + a.budget, 0)),
    '',
    '## Danh sách chuẩn bị',
  );
  for (const c of list)
    lines.push('- [' + (c.is_checked ? 'x' : ' ') + '] ' + c.section + ' · ' + c.label);
  return lines.join('\n');
}
