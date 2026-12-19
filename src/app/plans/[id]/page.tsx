import { plannerUser } from '@/lib/supabase/access';
import { notFound, redirect } from 'next/navigation';
import { server } from '@/lib/supabase/server';
import { readPlan } from '@/lib/supabase/data';
import Workspace from '@/components/Workspace';
import { z } from 'zod';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await server(),
    user = (await plannerUser(db));
  if (!user) redirect('/');
  const [initial, owner, editor, sheetData] = await Promise.all([
    readPlan(db, id),
    db.rpc('is_plan_owner', { p_plan_id: id }),
    db.rpc('is_plan_editor', { p_plan_id: id }),
    db.from('plan_sheet_data').select('plan_id').eq('plan_id', id).maybeSingle(),
  ]);
  if (!initial) notFound();
  return (
    <Workspace
      key={id}
      initial={initial}
      owner={owner.data === true}
      editor={editor.data === true}
      initialTable={!!sheetData.data}
      user={{
        user_id: user.id,
        display_name: user.user_metadata.full_name || 'Thành viên',
        avatar_url: user.user_metadata.avatar_url || null,
      }}
    />
  );
}
