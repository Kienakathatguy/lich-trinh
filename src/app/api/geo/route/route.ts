import { authenticated, fail } from '@/lib/api';
import { routeInput, route } from '@/lib/geo/routing';
export async function POST(req: Request) {
  if (!(await authenticated())) return fail(401, 'Vui lòng đăng nhập.');
  const result = routeInput.safeParse(await req.json().catch(() => null));
  if (!result.success) return fail(400, 'Lộ trình không hợp lệ.');
  return Response.json(await route(result.data));
}
