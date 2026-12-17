'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { client } from '@/lib/supabase/client';
import { readPlan } from '@/lib/supabase/data';
import { type Snapshot, type PlanMember } from '@/lib/types';
import { useToast } from '@/components/ui';
export function usePlanRealtime(initial: Snapshot, user?: PlanMember) {
  const [state, set] = useState(initial),
    [people, presence] = useState<PlanMember[]>([]),
    [busy, working] = useState(false);
  const id = initial.plan.id,
    toast = useToast(),
    revision = useRef(0),
    lock = useRef(false);
  const refresh = useCallback(async () => {
    if (lock.current || !user) return;
    const rev = ++revision.current;
    const data = await readPlan(client(), id);
    if (rev !== revision.current) return;
    if (data) set(data);
    else location.replace('/');
  }, [id, user]);
  useEffect(() => {
    if (!user) return;
    const db = client();
    const sync = () => {
      void refresh().catch(() => toast('Chưa đồng bộ được dữ liệu.'));
    };
    const channel = db
      .channel('presence:plan:' + id, { config: { presence: { key: user.user_id }, private: true } })
      .on('presence', { event: 'sync' }, () =>
        presence(
          Object.values(channel.presenceState<PlanMember>())
            .map((v) => v[0])
            .filter(Boolean),
        ),
      );
    for (const table of ['plans', 'activities', 'checklist_items']) {
      const filter = (table === 'plans' ? 'id' : 'plan_id') + '=eq.' + id;
      channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter }, sync);
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter }, sync);
      // Postgres sends only the primary key for deletes.
      channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, sync);
    }
    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        sync();
        await channel.track(user);
      }
    });
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('focus', sync);
      void db.removeChannel(channel);
    };
  }, [id, user, refresh, toast]);
  async function commit(optimistic: Snapshot, write: () => PromiseLike<{ error: unknown }>) {
    if (lock.current) return false;
    lock.current = true;
    revision.current++;
    working(true);
    set(optimistic);
    let success = false;
    try {
      const { error } = await write();
      if (error) throw error;
      success = true;
    } catch {
      set(state);
      toast('Không thể lưu. Hãy kiểm tra thay đổi mới nhất rồi thử lại.');
    } finally {
      lock.current = false;
      working(false);
      await refresh().catch(() => toast('Đang chờ kết nối lại.'));
    }
    return success;
  }
  return { state, people, busy, commit };
}
