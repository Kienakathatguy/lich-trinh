import { plannerUser } from '@/lib/supabase/access';
import { server } from '@/lib/supabase/server';
import { configured } from '@/lib/supabase/client';
import { planFields, safeNext } from '@/lib/types';
import Dashboard from '@/components/Dashboard';
export const dynamic = 'force-dynamic';
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const db = configured ? await server() : null;
  const user = db ? (await plannerUser(db)) : null;
  if (!db || !user) return <Dashboard next={next} loginError={!!params.error} />;
  const { data, error } = await db
    .from('plans')
    .select(
      `${planFields},owner_id,is_archived,activities(budget,end_time),plan_members(user_id,profiles(display_name,avatar_url)),profiles!plans_owner_id_fkey(display_name,avatar_url)`,
    )
    .order('updated_at', { ascending: false });
  if (error) throw Error('Không tải được kế hoạch');
  return (
    <Dashboard
      next={next}
      user={{
        user_id: user.id,
        display_name: user.user_metadata.full_name || 'Tôi',
        avatar_url: user.user_metadata.avatar_url || null,
      }}
      plans={data.map((p) => ({
        ...p,
        profiles: Array.isArray(p.profiles) ? p.profiles[0] : p.profiles,
        plan_members: p.plan_members.map((m) => ({
          ...m,
          profiles: Array.isArray(m.profiles) ? m.profiles[0] : m.profiles,
        })),
      }))}
    />
  );
}
