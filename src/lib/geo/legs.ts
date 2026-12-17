import { type Activity } from '../types';
import { byOrder, day } from '../itinerary';
import { z } from 'zod';
const result = z.object({
  legs: z
    .array(z.object({ minutes: z.int().nonnegative(), distanceKm: z.number().nonnegative() }))
    .length(1),
});
function key(prev: Activity | undefined, a: Activity) {
  if (!prev || day(prev) !== day(a) || prev.lat === null || a.lat === null) return '';
  return [prev.id, prev.lat, prev.lng, a.lat, a.lng, a.travel_mode].join('/');
}
export async function withLegs(before: Activity[], after: Activity[]) {
  const old = new Map(before.map((a, i) => [a.id, key(before[i - 1], a)]));
  const rows = [...after].sort(byOrder);
  for (const [i, a] of rows.entries()) {
    const prev = rows[i - 1],
      signature = key(prev, a);
    if (old.get(a.id) === signature) continue;
    let minutes = null,
      distance = null;
    if (signature) {
      const points = [prev, a].map(({ lat, lng }) => ({ lat, lng }));
      try {
        const response = await fetch('/api/geo/route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ points, mode: a.travel_mode === 'walking' ? 'walking' : 'driving' }),
        });
        if (response.ok) {
          const leg = result.parse(await response.json()).legs[0];
          minutes = leg.minutes;
          distance = leg.distanceKm <= 9999.99 ? leg.distanceKm : null;
        }
      } catch {
        /* Keep the edit even if a network lookup fails. */
      }
    }
    rows[i] = { ...a, travel_minutes_from_prev: minutes, travel_distance_km: distance };
  }
  return rows;
}
