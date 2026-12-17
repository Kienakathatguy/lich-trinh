import { plannerUser } from '@/lib/supabase/access';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { url, key, configured } from '@/lib/supabase/client';
export async function middleware(request: NextRequest) {
  let res = NextResponse.next({ request });
  let signedIn = false;
  if (configured) {
    const db = createServerClient(url!, key!, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values) {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          res = NextResponse.next({ request });
          values.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    signedIn = Boolean((await plannerUser(db)));
  }
  const path = request.nextUrl.pathname;
  if (!signedIn && /^\/(plans|invite|share)\//.test(path)) {
    const dest = new URL('/', request.url);
    dest.searchParams.set('next', path);
    const login = NextResponse.redirect(dest);
    res.cookies.getAll().forEach((c) => login.cookies.set(c));
    return login;
  }
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}
export const config = {
  matcher: ['/', '/plans/:path*', '/invite/:path*', '/share/:path*', '/auth/:path*'],
};
