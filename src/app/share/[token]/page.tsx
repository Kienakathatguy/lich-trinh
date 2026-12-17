import { plannerUser } from '@/lib/supabase/access';
import { notFound } from 'next/navigation';
import { server } from '@/lib/supabase/server';
import { configured } from '@/lib/supabase/client';
import { snapshot, token } from '@/lib/types';
import Workspace from '@/components/Workspace';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function PublicPlan({ params }: { params: Promise<{ token: string }> }) {
  const parsed = token.safeParse((await params).token);
  if (!configured || !parsed.success) notFound();
  const db = await server();
  if (!(await plannerUser(db))) notFound();
  const { data } = await db.rpc('get_public_plan_by_view_token', { p_token: parsed.data });
  const result = snapshot.safeParse(data);
  if (!result.success) notFound();
  return (
    <Workspace
      key={parsed.data}
      initial={result.data}
      viewToken={parsed.data}
      signedIn
    />
  );
}
