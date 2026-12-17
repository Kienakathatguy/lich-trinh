import { z } from 'zod';
import { authenticated, fail } from '@/lib/api';
import { search } from '@/lib/geo/geocode';
import { place } from '@/lib/types';
const query = z
  .object({
    q: z.string().trim().min(2).max(300),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    mode: z.enum(['suggest', 'lookup']).optional(),
  })
  .strict();
export async function GET(req: Request) {
  if (!(await authenticated())) return fail(401, 'Vui lòng đăng nhập.');
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return fail(400, 'Địa điểm không hợp lệ.');
  const { q, lat, lng, mode } = parsed.data;
  return Response.json(
    z
      .array(place)
      .parse(
        await search(
          q,
          lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
          mode === 'suggest',
        ),
      ),
  );
}
