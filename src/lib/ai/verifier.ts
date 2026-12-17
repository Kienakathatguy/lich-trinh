import 'server-only';
import { distance, search, type Point } from '../geo/geocode';
import { estimate } from '../geo/routing';
import { newStop, type Activity } from '../types';
import { byTime, day, shift, stamp } from '../itinerary';
import type { z } from 'zod';
import type { AiActivitySchema, AiDraftSchema } from './schemas';
import { matchPlanningSource, type PlanningSource } from './sources';
type Stop = z.infer<typeof AiActivitySchema>;
export function intent(brief: string, configured?: string | null) {
  const normalized = brief.replace(/(\d)[.,](?=\d{3}(?:[.,]\d{3})*(?:\s|đ|₫|$))/g, '$1');
  const match = normalized.match(
    /(?:ngân sách|tổng chi phí|tối đa|khoảng|dưới)?\s*(\d+(?:[.,]\d+)?)\s*(triệu|tr\b|k\b|nghìn|ngàn|đồng|vnd|₫|đ(?!ê))/i,
  );
  const amount = match
    ? Number(match[1].replace(',', '.')) *
      (/^tr/i.test(match[2]) ? 1e6 : /^(ng|k)/i.test(match[2]) ? 1000 : 1)
    : null;
  const destination =
    configured ||
    brief.match(/(?:đi |ở |tại |đến |khám phá )(.+?)(?= trong | cho | \d|[.;]|$)/i)?.[1]?.trim() ||
    brief.split(/\s+\d|[,.;]/)[0].replace(/^hẹn hò /i, '');
  return {
    destination,
    num_days: Number(brief.match(/(\d+)\s*(?:ngày|n\d)/i)?.[1]) || 1,
    party_size: Number(brief.match(/(\d+)\s*người/i)?.[1]) || null,
    budget_vnd: amount,
    pace: brief.match(/thư thả|chậm|nhanh|dày/i)?.[0],
    avoid: brief.match(/(?:tránh|không thích) ([^.;]+)/i)?.[1],
    must_haves: brief.match(/(?:phải|muốn|thích) ([^.;]+)/i)?.[1],
  };
}
export function locate(
  stop: Stop,
  anchor: Point | undefined,
  point: Point | undefined,
  sources: string[],
) {
  const valid =
    !!point && (stop.category === 'transport' || (!!anchor && distance(anchor, point) <= 80));
  return {
    ...newStop(),
    ...stop,
    source_url: sources.includes(stop.source_url) ? stop.source_url : '',
    lat: valid ? point.lat : null,
    lng: valid ? point.lng : null,
    place_verified: valid,
    notes: valid
      ? stop.notes
      : [stop.notes, 'Cần kiểm tra lại vị trí thực tế'].filter(Boolean).join('. '),
  };
}
export function schedule(rows: Activity[], date: string) {
  const sorted = [...rows].sort(byTime);
  const offset = (stamp(date) - stamp(day(sorted[0]))) / 60000;
  const output: Activity[] = [];
  for (const row of sorted) {
    const prev = output.at(-1);
    const leg =
      prev && prev.lat !== null && row.lat !== null
        ? estimate(
            { lat: prev.lat, lng: prev.lng! },
            { lat: row.lat, lng: row.lng! },
            row.travel_mode === 'walking',
          )
        : null;
    const start = shift(row.start_time, offset);
    const earliest = prev ? shift(prev.end_time, leg?.minutes ?? 0) : start;
    const start_time = start < earliest ? earliest : start;
    output.push({
      ...row,
      start_time,
      end_time: shift(start_time, (stamp(row.end_time) - stamp(row.start_time)) / 60000),
      sort_order: output.length,
      travel_minutes_from_prev: leg?.minutes ?? null,
      travel_distance_km: leg?.distanceKm ?? null,
    });
  }
  return output;
}
export async function verifyStops(
  stops: Stop[],
  anchor: Point | undefined,
  sources: string[],
  deadline: number,
) {
  const out: Activity[] = [];
  for (const stop of stops) {
    const query = [stop.location_name || stop.title, stop.address].filter(Boolean).join(' ');
    const places = Date.now() + 4800 < deadline ? await search(query, anchor) : [];
    out.push(locate(stop, anchor, places[0], sources));
  }
  return out;
}
export async function verifyDraft(
  draft: z.infer<typeof AiDraftSchema>,
  date: string,
  anchor: Point | undefined,
  sources: string[],
  deadline: number,
  evidence: PlanningSource[] = [],
) {
  // An unanchored model suggestion cannot serve as independent geographic evidence.
  const center = anchor;
  const stops = evidence.length ? draft.activities.map((stop) => ({
    ...stop,
    source_url: matchPlanningSource(stop.location_name, stop.source_url, evidence),
  })) : draft.activities;
  const activities = schedule(await verifyStops(stops, center, sources, deadline), date);
  return {
    ...draft,
    activities,
    center_lat: center?.lat ?? null,
    center_lng: center?.lng ?? null,
    total: activities.reduce((sum, a) => sum + a.budget, 0),
  };
}
