'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, CalendarDays, MapPin, ArrowUpRight } from 'lucide-react';
import { Header, Login, Modal, PlanForm, useToast, Avatars } from './ui';
import { configured, client } from '@/lib/supabase/client';
import { type Plan, type PlanMember, labels, type Vibe } from '@/lib/types';
import { importHashShare } from '@/lib/legacy/importHashShare';
import { money, shortDate } from '@/lib/itinerary';
type Card = Plan & {
  owner_id: string;
  is_archived: boolean;
  activities: { budget: number; end_time: string }[];
  profiles: Omit<PlanMember, 'user_id'>;
  plan_members: { user_id: string; profiles: Omit<PlanMember, 'user_id'> }[];
};
const filters = { all: 'Tất cả', ...labels, archive: 'Đã lưu trữ' };
function Landing({ next, error }: { next: string; error?: boolean }) {
  const [mode, set] = useState<Vibe>('travel');
  const travel = mode === 'travel';
  const example = travel
    ? [
        ['07:30', 'Dạo quanh hồ Xuân Hương', 'Phường Xuân Hương'],
        ['09:00', 'Cà phê bên hồ', 'Thủy Tạ'],
        ['11:30', 'Ăn trưa ở chợ Đà Lạt', 'Đường Nguyễn Thị Minh Khai'],
      ]
    : [
        ['16:30', 'Ngắm hoàng hôn', 'Hồ Tây'],
        ['18:30', 'Ăn tối bên hồ', 'Đường Thanh Niên'],
        ['20:00', 'Đi bộ và ăn kem', 'Trúc Bạch'],
      ];
  return (
    <div className="landing" data-theme={mode}>
      <Header />
      <main className="wrap intro">
        <section>
          <h1>
            {travel ? 'Chuyến đi của bạn,' : 'Buổi hẹn của bạn,'}
            <br />
            <em>từng điểm dừng.</em>
          </h1>
          <p>
            Cùng nhau chọn địa điểm, sắp xếp thời gian và theo dõi chi phí trên một lịch trình chung.
          </p>
          {configured ? (
            <Login next={next} />
          ) : (
            <p className="notice">Cần kết nối Supabase để đăng nhập và lưu kế hoạch.</p>
          )}
          {error && <p role="alert">Không thể đăng nhập. Hãy dùng tài khoản Google đã được cấp quyền.</p>}
        </section>
        <section className="paper example">
          <div className="spread">
            <span>Lịch trình mẫu</span>
            <div className="row">
              {(['travel', 'date'] as const).map((v) => (
                <button key={v} aria-pressed={mode === v} onClick={() => set(v)}>
                  {labels[v]}
                </button>
              ))}
            </div>
          </div>
          <h2>{travel ? 'Một sáng ở Đà Lạt' : 'Chiều bên Hồ Tây'}</h2>
          {example.map(([time, title, location]) => (
            <div className="exampleStop" key={time}>
              <time>{time}</time>
              <div>
                <strong>{title}</strong>
                <p>
                  <MapPin size={14} /> {location}
                </p>
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
export default function Dashboard({
  next,
  user,
  plans = [],
  loginError,
}: {
  next: string;
  user?: PlanMember;
  plans?: Card[];
  loginError?: boolean;
}) {
  const router = useRouter(),
    toast = useToast();
  const [creating, create] = useState(false),
    [filter, setFilter] = useState<keyof typeof filters>('all');
  const [legacy, setLegacy] = useState<ReturnType<typeof importHashShare>>(),
    [working, setWorking] = useState(false);
  useEffect(() => {
    try {
      const hash = location.hash.startsWith('#share=')
        ? location.hash
        : sessionStorage.getItem('legacy');
      if (hash) {
        setLegacy(importHashShare(hash));
        sessionStorage.setItem('legacy', hash);
        history.replaceState(null, '', location.pathname + location.search);
      }
    } catch {
      sessionStorage.removeItem('legacy');
      toast('Không đọc được lịch trình cũ.');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dismiss = () => {
    sessionStorage.removeItem('legacy');
    setLegacy(undefined);
  };
  const legacyNotice = legacy && (
    <div className="wrap paper spread">
      <strong>{legacy.p_title}</strong>
      {user ? (
        <button
          disabled={working}
          onClick={async () => {
            setWorking(true);
            const { data, error } = await client().rpc('import_plan', legacy);
            setWorking(false);
            if (error) return toast('Không thể nhập lịch trình.');
            dismiss();
            router.push('/plans/' + data);
          }}
        >
          Nhập lịch trình cũ
        </button>
      ) : (
        <p>Đăng nhập để nhập lịch trình đã chia sẻ.</p>
      )}
      <button onClick={dismiss}>Bỏ qua</button>
    </div>
  );
  if (!user)
    return (
      <>
        {legacyNotice}
        <Landing next={next} error={loginError} />
      </>
    );
  const visible = plans.filter((p) =>
    filter === 'archive' ? p.is_archived : !p.is_archived && (filter === 'all' || p.vibe === filter),
  );
  async function act(p: Card, action: 'copy' | 'archive' | 'delete') {
    if (action === 'delete' && !confirm('Xóa vĩnh viễn kế hoạch “' + p.title + '” cùng các hoạt động?'))
      return;
    setWorking(true);
    const db = client();
    const result =
      action === 'copy'
        ? await db.rpc('clone_public_plan', { p_plan_id: p.id })
        : await (
            action === 'archive'
              ? db.from('plans').update({ is_archived: !p.is_archived })
              : db.from('plans').delete()
          )
            .eq('id', p.id)
            .select('id')
            .single();
    setWorking(false);
    if (result.error) return toast('Không thể cập nhật kế hoạch.');
    if (action === 'copy') router.push('/plans/' + result.data);
    router.refresh();
  }
  return (
    <>
      <Header user={user} />
      <main className="wrap stack">
        {legacyNotice}
        <div className="spread">
          <h1>Kế hoạch</h1>
          <button className="primary" onClick={() => create(true)}>
            <Plus size={16} />
            Tạo kế hoạch mới
          </button>
        </div>
        <nav className="row">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => (
            <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {filters[k]}
            </button>
          ))}
        </nav>
        {[true, false].map((own) => {
          const cards = visible.filter((p) => (p.owner_id === user.user_id) === own);
          if (!cards.length && !own) return null;
          return (
            <section key={String(own)} className="stack">
              <h2>{own ? 'Kế hoạch của tôi' : 'Được chia sẻ với tôi'}</h2>
              {!cards.length && <p>Chưa có kế hoạch trong mục này.</p>}
              <div className="grid">
                {cards.map((p) => {
                  const end = p.activities.reduce(
                    (d, a) => (a.end_time.slice(0, 10) > d ? a.end_time.slice(0, 10) : d),
                    p.start_date,
                  );
                  return (
                    <article key={p.id} data-theme={p.vibe} className="paper stack">
                      <div className="spread">
                        <span className="tag">{labels[p.vibe]}</span>
                        <Avatars
                          people={[
                            { ...p.profiles, user_id: p.owner_id },
                            ...p.plan_members.map((m) => ({ ...m.profiles, user_id: m.user_id })),
                          ]}
                        />
                      </div>
                      <Link href={'/plans/' + p.id}>
                        <h2>
                          {p.title} <ArrowUpRight size={16} />
                        </h2>
                        <p>{p.destination_name}</p>
                      </Link>
                      <p>
                        <CalendarDays size={16} /> {shortDate(p.start_date)}
                        {end !== p.start_date ? ' – ' + shortDate(end) : ''}/{end.slice(0, 4)} ·{' '}
                        {p.activities.length} hoạt động
                      </p>
                      <strong>{money(p.activities.reduce((sum, a) => sum + a.budget, 0))}</strong>
                      <div className="row">
                        {(['copy', 'archive', 'delete'] as const).map(
                          (k) =>
                            (own || k === 'copy') && (
                              <button key={k} disabled={working} onClick={() => act(p, k)}>
                                {k === 'copy'
                                  ? 'Nhân bản'
                                  : k === 'delete'
                                    ? 'Xóa'
                                    : p.is_archived
                                      ? 'Khôi phục'
                                      : 'Lưu trữ'}
                              </button>
                            ),
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
        {creating && (
          <Modal title="Tạo kế hoạch mới" close={() => create(false)}>
            <PlanForm
              save={async (fields) => {
                const { data, error } = await client()
                  .from('plans')
                  .insert({ ...fields, owner_id: user.user_id })
                  .select('id')
                  .single();
                if (error) return toast('Không thể tạo kế hoạch.');
                router.push('/plans/' + data.id);
              }}
            />
          </Modal>
        )}
      </main>
    </>
  );
}
