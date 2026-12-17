import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { fail } from '@/lib/api';
import { healthCheck } from '@/lib/supabase/admin';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const secret = process.env.HEALTH_CRON_SECRET;
  const auth = z
    .string()
    .regex(/^Bearer \S+$/)
    .safeParse(req.headers.get('authorization'));
  if (!secret || !auth.success) return fail(401, 'Không có quyền truy cập.');
  const value = Buffer.from(auth.data),
    expected = Buffer.from('Bearer ' + secret);
  if (value.length !== expected.length || !timingSafeEqual(value, expected))
    return fail(401, 'Không có quyền truy cập.');
  if (!(await healthCheck())) return fail(503, 'Chưa kết nối được cơ sở dữ liệu.');
  return Response.json(
    z
      .object({ ok: z.literal(true), ts: z.iso.datetime() })
      .parse({ ok: true, ts: new Date().toISOString() }),
  );
}
