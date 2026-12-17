import 'server-only';
import { z } from 'zod';
import { type GeoPlace, place, coords } from '../types';
export type Point = z.infer<typeof coords>;
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = Math.PI / 180;
  const s =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, s)));
}
export const distance = (a: Point, b: Point) => haversineKm(a.lat, a.lng, b.lat, b.lng);
const photon = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.record(z.string(), z.unknown()),
    }),
  ),
});
const nominatim = z.array(
  z.object({ display_name: z.string(), lat: z.coerce.number(), lon: z.coerce.number() }),
);
const cache = new Map<string, { until: number; rows: GeoPlace[] }>();
let lastLookup = 0;
export async function search(q: string, center?: Point, autocomplete = false): Promise<GeoPlace[]> {
  const { lat, lng } = center ?? { lat: 16.047, lng: 108.206 };
  const params = new URLSearchParams({ q, limit: '5', lat: String(lat), lon: String(lng) });
  const key = params.toString(),
    hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.rows;
  const options = { headers: { 'User-Agent': 'LichTrinhApp/1.0' }, signal: AbortSignal.timeout(2400) };
  let rows: GeoPlace[] = [];
  try {
    const response = await fetch('https://photon.komoot.io/api/?' + params, options);
    const data = photon.parse(await response.json());
    rows = data.features.map(({ geometry, properties: p }) =>
      place.parse({
        name: p.name || p.street || q,
        address: [p.housenumber, p.street, p.district, p.city, p.state, p.country]
          .filter(Boolean)
          .join(', '),
        lat: geometry.coordinates[1],
        lng: geometry.coordinates[0],
      }),
    );
  } catch {
    /* A missing match is returned as unverified. */
  }
  // Public Nominatim forbids autocomplete. Only use it for explicit lookups.
  if (!rows.length && !autocomplete && Date.now() - lastLookup >= 1100) {
    lastLookup = Date.now();
    try {
      const query = new URLSearchParams({
        format: 'json',
        limit: '5',
        q,
        ...(!center || (center.lat > 8 && center.lat < 24 && center.lng > 102 && center.lng < 110)
          ? { countrycodes: 'vn' }
          : {}),
      });
      const response = await fetch('https://nominatim.openstreetmap.org/search?' + query, {
        ...options,
        signal: AbortSignal.timeout(2200),
      });
      rows = nominatim
        .parse(await response.json())
        .map((p) =>
          place.parse({
            name: p.display_name.split(',')[0],
            address: p.display_name,
            lat: p.lat,
            lng: p.lon,
          }),
        );
    } catch {
      return [];
    }
  }
  if (rows.length) {
    if (cache.size >= 500) cache.delete(cache.keys().next().value!);
    cache.set(key, { rows, until: Date.now() + 3600000 });
  }
  return rows;
}
