'use client';
import AiGeneratorCard from './ai/AiGeneratorCard';
import AiCommandBar from './ai/AiCommandBar';
import SwapPopover from './ai/SwapPopover';
import MapPanel from './map/MapPanel';
import { withLegs } from '@/lib/geo/legs';
import { googleMapsUrl } from '@/lib/geo/deepLinks';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  type PlanMember,
  type Plan,
  type Snapshot,
  type Activity,
  type ChecklistItem,
  newStop,
  labels,
} from '@/lib/types';
import {
  byOrder,
  byTime,
  groupActivitiesByDay,
  exportPlanToMarkdown,
  autoReflowTimes,
  money,
  day,
  shift,
} from '@/lib/itinerary';
import { client } from '@/lib/supabase/client';
import { usePlanRealtime } from '@/hooks/usePlanRealtime';
import { Avatars, Header, Login, Modal, PlanForm, useToast } from './ui';
import ShareModal from './ShareModal';
import DayTabs from './timeline/DayTabs';
import ActivityList from './timeline/ActivityList';
import ActivityModal from './timeline/ActivityModal';
import SharedChecklist from './checklist/SharedChecklist';
import PlanSheetTable from './PlanSheetTable';
type Props = {
  initial: Snapshot;
  user?: PlanMember;
  owner?: boolean;
  editor?: boolean;
  viewToken?: string;
  signedIn?: boolean;
  initialTable?: boolean;
};
export default function Workspace({ initial, user, owner, editor, viewToken, signedIn, initialTable }: Props) {
  const { state, people, busy, commit } = usePlanRealtime(initial, user);
  const { plan, checklist_items: list } = state;
  const rows = [...state.activities].sort(byOrder);
  const groups = groupActivitiesByDay(rows, plan.start_date);
  const [swap, selectSwap] = useState<Activity>();
  const revision = JSON.stringify([plan, rows.map((a) => [a.id, a.updated_at])]);
  const [active, highlight] = useState(''),
    [map, toggle] = useState(false),
    [sheet, showSheet] = useState<Activity>();
  const [tab, choose] = useState(initialTable ? 'sheet' : ''),
    [modal, open] = useState(''),
    [editing, edit] = useState<Activity>();
  const selected = tab === 'list' || tab === 'sheet' || groups.some((g) => g.date === tab) ? tab : '';
  const shown = selected ? groups.filter((g) => g.date === selected) : groups;
  const id = plan.id,
    toast = useToast(),
    router = useRouter();
  const reflow = useRef<(date: string) => void>(() => {});
  function saveRows(next: Activity[], meta?: Partial<Plan>) {
    const versions = Object.fromEntries(rows.map((a) => [a.id, a.updated_at]));
    return commit({ ...state, activities: next, plan: { ...plan, ...meta } }, async () =>
      client().rpc('save_stops', {
        p_plan_id: id,
        p_versions: versions,
        p_rows: await withLegs(rows, next),
        p_title: meta?.title,
        p_destination: meta?.destination_name,
        p_lat: meta?.center_lat,
        p_lng: meta?.center_lng,
      }),
    );
  }
  reflow.current = (date) => {
    const changed = autoReflowTimes(rows.filter((a) => day(a) === date));
    void saveRows([...rows.filter((a) => day(a) !== date), ...changed]);
  };
  async function saveActivity(a: Activity) {
    if (a.updated_at && a.updated_at !== rows.find((r) => r.id === a.id)?.updated_at) return false;
    const others = rows.filter((r) => r.id !== a.id);
    const same = others.filter((r) => day(r) === day(a));
    if (!a.updated_at || day(rows.find((r) => r.id === a.id)!) !== day(a)) {
      same.push(a);
      same.sort(byTime);
    } else {
      same.push(a);
      same.sort(byOrder);
    }
    const saved = await saveRows([
      ...others.filter((r) => day(r) !== day(a)),
      ...same.map((row, sort_order) => ({ ...row, sort_order })),
    ]);
    if (saved && selected && selected !== 'sheet') choose(day(a));
    return saved;
  }
  function saveCheck(item: ChecklistItem, action: 'add' | 'update' | 'delete') {
    const next =
      action === 'add'
        ? [...list, item]
        : action === 'delete'
          ? list.filter((c) => c.id !== item.id)
          : list.map((c) => (c.id === item.id ? item : c));
    return commit({ ...state, checklist_items: next }, () => {
      const table = client().from('checklist_items');
      if (action === 'add') return table.insert({ ...item, plan_id: id });
      return (action === 'delete' ? table.delete() : table.update({ is_checked: item.is_checked }))
        .eq('id', item.id)
        .eq('plan_id', id)
        .select('id')
        .single();
    });
  }
  function download() {
    const href = URL.createObjectURL(
      new Blob([exportPlanToMarkdown(plan, rows, list)], { type: 'text/markdown;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = href;
    a.download = plan.title + '.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return (
    <div data-theme={plan.vibe} className="workspace">
      <Header user={user} />
      <main className="wrap stack">
        <div className="spread">
          <span className="tag">
            {labels[plan.vibe]} · {plan.start_date.split('-').reverse().join('/')}
          </span>
          <div className="row">
            {people.length > 1 && (
              <>
                Đang cùng xem <Avatars people={people} />
              </>
            )}
            {editor && <button onClick={() => open('plan')}>Sửa kế hoạch</button>}
            <button onClick={download}>Xuất Markdown</button>
            {owner && <button onClick={() => open('share')}>Chia sẻ</button>}
          </div>
        </div>
        <h1>{plan.title}</h1>
        <p>
          {plan.destination_name && plan.destination_name + ' · '}
          {rows.length} hoạt động · Chi phí hoạt động{' '}
          <strong>{money(rows.reduce((s, a) => s + a.budget, 0))}</strong>
        </p>
        {viewToken &&
          (signedIn ? (
            <button
              className="primary"
              onClick={async () => {
                const { data, error } = await client().rpc('clone_public_plan', {
                  p_view_token: viewToken,
                });
                if (error) return toast('Không sao chép được kế hoạch.');
                router.push('/plans/' + data);
              }}
            >
              Sao chép về tài khoản của tôi
            </button>
          ) : (
            <section>
              <p>Đăng nhập để sao chép về tài khoản của tôi.</p>
              <Login next={'/share/' + viewToken} />
            </section>
          ))}
        <div className="row">
          <DayTabs groups={groups} selected={selected} choose={choose} />
          {user && <button aria-pressed={selected === 'sheet'} onClick={() => choose('sheet')}>Bảng kế hoạch</button>}
        </div>
        <fieldset disabled={busy} aria-busy={busy}>
          {selected === 'sheet' && user ? (
            <PlanSheetTable
              planId={id}
              editor={!!editor}
              rows={rows}
              editActivity={editor ? edit : undefined}
              addActivity={editor ? (title, notes) => {
                const start_time = plan.start_date + 'T09:00';
                edit({ ...newStop(), title: title || '', notes: notes || '', start_time, end_time: shift(start_time, 60) });
              } : undefined}
              removeActivity={editor ? (row) => {
                if (confirm('Xóa hoạt động này?')) void saveRows(rows.filter((a) => a.id !== row.id));
              } : undefined}
            />
          ) : selected === 'list' ? (
            <SharedChecklist items={list} save={editor ? saveCheck : undefined} />
          ) : (
            <>
              <nav className="mobile row switch">
                <button aria-pressed={!map} onClick={() => toggle(false)}>
                  Lịch trình
                </button>
                <button aria-pressed={map} onClick={() => toggle(true)}>
                  Bản đồ
                </button>
              </nav>
              <div className={'split ' + (map ? 'showMap' : '')}>
                <div className="stack timeline">
                  {editor && (
                    <button
                      className="primary"
                      onClick={() => {
                        const last = shown.at(-1)?.activities.at(-1);
                        const start_time = last
                          ? shift(last.end_time, 15)
                          : (selected || plan.start_date) + 'T09:00';
                        edit({ ...newStop(), start_time, end_time: shift(start_time, 60) });
                      }}
                    >
                      + Thêm hoạt động
                    </button>
                  )}
                  {editor && (
                    <div key={revision} className="stack">
                      <AiGeneratorCard plan={plan} empty={!rows.length} apply={saveRows} />
                      {!!rows.length && (
                        <AiCommandBar
                          key={selected}
                          id={id}
                          selected={selected}
                          rows={rows}
                          apply={saveRows}
                        />
                      )}
                      {swap && rows.find((a) => a.id === swap.id)?.updated_at === swap.updated_at && (
                        <SwapPopover
                          id={id}
                          row={swap}
                          rows={rows}
                          apply={saveRows}
                          close={() => selectSwap(undefined)}
                        />
                      )}
                    </div>
                  )}
                  <ActivityList
                    gallery={user ? { planId: id, userId: user.user_id, editor: !!editor } : undefined}
                    swap={selectSwap}
                    optimize={(a) => reflow.current(day(a))}
                    active={active}
                    focusPin={(id, open) => {
                      highlight(id);
                      if (open) toggle(true);
                    }}
                    groups={shown}
                    rows={rows}
                    edit={editor ? edit : undefined}
                    remove={(a) => {
                      if (confirm('Xóa hoạt động này?'))
                        void saveRows(rows.filter((r) => r.id !== a.id));
                    }}
                    reorder={async (next, date) => {
                      if ((await saveRows(next)) && date)
                        toast('Thứ tự mới chưa khớp với giờ.', () => reflow.current(date));
                    }}
                  />
                </div>
                <aside className="mapPanel">
                  <MapPanel
                    plan={plan}
                    rows={shown.flatMap((g) => g.activities)}
                    active={active}
                    select={(id) => {
                      highlight(id);
                      if (matchMedia('(max-width:1023px)').matches)
                        showSheet(rows.find((r) => r.id === id));
                      else
                        document
                          .getElementById('stop-' + id)
                          ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    }}
                  />
                </aside>
              </div>
              <button className="mobile quick primary" onClick={() => toggle(!map)}>
                {map ? 'Lịch trình' : 'Bản đồ'}
              </button>
            </>
          )}
        </fieldset>
        {sheet && (
          <Modal title={sheet.title} close={() => showSheet(undefined)}>
            <p>
              {sheet.location_name} · {sheet.address}
            </p>
            <a href={googleMapsUrl(sheet)} target="_blank" rel="noopener noreferrer">
              Mở Google Maps ↗
            </a>
            <button
              onClick={() => {
                toggle(false);
                showSheet(undefined);
                requestAnimationFrame(() =>
                  document.getElementById('stop-' + sheet.id)?.scrollIntoView({ block: 'center' }),
                );
              }}
            >
              Xem hoạt động
            </button>
          </Modal>
        )}
        {editing && (
          <ActivityModal plan={plan} row={editing} close={() => edit(undefined)} save={saveActivity} />
        )}
        {modal === 'share' && <ShareModal id={id} close={() => open('')} />}
        {modal === 'plan' && (
          <Modal title="Sửa kế hoạch" close={() => open('')}>
            <PlanForm
              plan={plan}
              save={async (fields) => {
                if (
                  await commit({ ...state, plan: { ...plan, ...fields } }, () =>
                    client().from('plans').update(fields).eq('id', id).select('id').single(),
                  )
                )
                  open('');
              }}
            />
          </Modal>
        )}
      </main>
    </div>
  );
}
