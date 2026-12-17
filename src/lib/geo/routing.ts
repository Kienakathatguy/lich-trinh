import 'server-only';
import { z } from 'zod';
import { coords } from '../types';
import { distance, type Point } from './geocode';
export const routeInput = z.object({
  points: z.array(coords).min(2).max(25),
  mode: z.enum(['driving', 'walking']),
});
const pair = z.tuple([coords.shape.lat, coords.shape.lng]);
export const routeOutput = z.object({
  legs: z.array(z.object({ minutes: z.int().nonnegative(), distanceKm: z.number().nonnegative() })),
  geometry: z.array(pair),
});
const segment = z.object({ duration: z.number().nonnegative(), distance: z.number().nonnegative() });
const geometry = z.object({
  coordinates: z.array(z.tuple([coords.shape.lng, coords.shape.lat])).min(2),
});
const ors = z.object({
  features: z.array(z.object({ properties: z.object({ segments: z.array(segment) }), geometry })).min(1),
});
const osrm = z.object({ routes: z.array(z.object({ legs: z.array(segment), geometry })).min(1) });
export function estimate(a: Point, b: Point, walking: boolean) {
  const km = distance(a, b) * 1.35;
  return { minutes: Math.ceil((km * 60) / (walking ? 4.5 : 35)), distanceKm: Number(km.toFixed(2)) };
}
export async function route({ points, mode }: z.infer<typeof routeInput>) {
  const coordinates = points.map((p) => [p.lng, p.lat]);
  const key = process.env.ORS_API_KEY;
  for (const provider of ['ors', 'osrm']) {
    try {
      let legs, shape;
      if (provider === 'ors') {
        if (!key) continue;
        const res = await fetch(
          'https://api.openrouteservice.org/v2/directions/' +
            (mode === 'walking' ? 'foot-walking' : 'driving-car') +
            '/geojson',
          {
            method: 'POST',
            headers: { Authorization: key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ coordinates }),
            signal: AbortSignal.timeout(3500),
          },
        );
        const f = ors.parse(await res.json()).features[0];
        legs = f.properties.segments;
        shape = f.geometry;
      } else {
        if (mode === 'walking') continue;
        const res = await fetch(
          'https://router.project-osrm.org/route/v1/driving/' +
            coordinates.join(';') +
            '?overview=simplified&geometries=geojson',
          { signal: AbortSignal.timeout(3000) },
        );
        const r = osrm.parse(await res.json()).routes[0];
        legs = r.legs;
        shape = r.geometry;
      }
      if (legs.length === points.length - 1)
        return routeOutput.parse({
          geometry: shape.coordinates.map(([lng, lat]) => [lat, lng]),
          legs: legs.map((l) => ({
            minutes: Math.ceil(l.duration / 60),
            distanceKm: Number((l.distance / 1000).toFixed(2)),
          })),
        });
    } catch {
      /* Try the next available route provider. */
    }
  }
  return routeOutput.parse({
    geometry: points.map((p) => [p.lat, p.lng]),
    legs: points.slice(1).map((p, i) => estimate(points[i], p, mode === 'walking')),
  });
}
