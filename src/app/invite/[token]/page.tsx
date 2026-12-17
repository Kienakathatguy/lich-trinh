import { redirect, notFound } from 'next/navigation';
import { server } from '@/lib/supabase/server';
import { token } from '@/lib/types';
export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const parsed = token.safeParse((await params).token);
  if (!parsed.success) notFound();
  const { data, error } = await (
    await server()
  ).rpc('join_plan_by_invite_token', { p_token: parsed.data });
  if (error || !data) notFound();
  redirect('/plans/' + data);
}
