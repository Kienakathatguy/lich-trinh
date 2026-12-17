import { plannerUser } from '@/lib/supabase/access';
import 'server-only';
import { configured } from './supabase/client';
import { server } from './supabase/server';
import { z } from 'zod';
export function fail(status: number, error: string) {
  return Response.json(z.object({ error: z.string() }).parse({ error }), { status });
}
export async function authenticated() {
  if (!configured) return null;
  const db = await server();
  return (await plannerUser(db)) ? db : null;
}
