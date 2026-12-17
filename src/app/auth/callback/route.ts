import { plannerUser } from '@/lib/supabase/access';
import { NextResponse } from 'next/server';
import { server } from '@/lib/supabase/server';
import { configured } from '@/lib/supabase/client';
import { safeNext } from '@/lib/types';
import { z } from 'zod';
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const code = z.string().min(1).max(2048).safeParse(params.get('code'));
  const next = safeNext(params.get('next'));
  if (configured && code.success) {
    const db = await server();
    const { error } = await db.auth.exchangeCodeForSession(code.data);
    if (!error) {
      if (await plannerUser(db)) return NextResponse.redirect(new URL(next, req.url));
      await db.auth.signOut({ scope: 'local' });
    }
  }
  const dest = new URL('/', req.url);
  dest.searchParams.set('error', 'login');
  dest.searchParams.set('next', next);
  return NextResponse.redirect(dest);
}
