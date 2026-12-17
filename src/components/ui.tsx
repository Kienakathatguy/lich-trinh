'use client';
import PlaceSearch from './map/PlaceSearch';
import type { GeoPlace } from '@/lib/types';
import Link from 'next/link';
import { useCallback, useState, useEffect, useRef, createContext, useContext } from 'react';
import { X, ArrowUpRight, LogOut } from 'lucide-react';
import { client } from '@/lib/supabase/client';
import { type PlanMember, type Plan, labels } from '@/lib/types';
type Notice = { message: string; action?: () => void };
const Toast = createContext<(message: string, action?: () => void) => void>(() => {});
export const useToast = () => useContext(Toast);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, set] = useState<Notice>();
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => set(undefined), toast.action ? 12000 : 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  const notify = useCallback((message: string, action?: () => void) => set({ message, action }), []);
  return (
    <Toast.Provider value={notify}>
      {children}
      <div aria-live="polite">
        {toast && (
          <div className="toast">
            {toast.message}{' '}
            {toast.action && (
              <button
                onClick={() => {
                  set(undefined);
                  toast.action?.();
                }}
              >
                Tự xếp lại giờ
              </button>
            )}
          </div>
        )}
      </div>
    </Toast.Provider>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="spread">
        <h2>{title}</h2>
        <button className="bare" aria-label="Đóng" onClick={close}>
          <X size={16} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Avatars({ people }: { people: PlanMember[] }) {
  return (
    <div className="avatars">
      {people.map((p) => (
        <span key={p.user_id} title={p.display_name} aria-label={p.display_name} className="avatar">
          {p.avatar_url?.startsWith('https://') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt={p.display_name} src={p.avatar_url} referrerPolicy="no-referrer" />
          ) : (
            (p.display_name || 'Thành viên').slice(0, 1)
          )}
        </span>
      ))}
    </div>
  );
}
export function Header({ user, children }: { user?: PlanMember; children?: React.ReactNode }) {
  const toast = useToast();
  return (
    <header>
      <div className="wrap spread">
        <Link className="brand" href="/">
          <span>
            <ArrowUpRight size={20} />
          </span>
          Lịch Trình
        </Link>
        <div className="row">
          {children}
          {user && (
            <>
              <Avatars people={[user]} />
              <button
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="bare"
                onClick={async () => {
                  const { error } = await client().auth.signOut();
                  if (error) toast('Đăng xuất chưa thành công.');
                  else location.assign('/');
                }}
              >
                <LogOut size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
export function Login({ next }: { next: string }) {
  const toast = useToast();
  return (
    <button
      className="primary"
      onClick={async () => {
        const url = new URL('/auth/callback', location.origin);
        url.searchParams.set('next', next);
        const { error } = await client().auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: url.href },
        });
        if (error) toast('Không thể đăng nhập. Vui lòng thử lại.');
      }}
    >
      Đăng nhập với Google <ArrowUpRight size={16} />
    </button>
  );
}
export function PlanForm({
  plan,
  save,
}: {
  plan?: Plan;
  save: (data: Omit<Plan, 'id'>) => Promise<void>;
}) {
  const [pending, set] = useState(false);
  const [point, pick] = useState<GeoPlace | null>();
  const [vibe, choose] = useState(plan?.vibe || 'travel');
  const now = new Date();
  const today = new Date(now.valueOf() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        set(true);
        const destination_name = String(data.get('destination')).trim();
        const same = destination_name === plan?.destination_name;
        try {
          await save({
            title: String(data.get('title')).trim(),
            vibe,
            start_date: String(data.get('date')),
            destination_name,
            center_lat: point?.lat ?? (same && point === undefined ? plan.center_lat : null),
            center_lng: point?.lng ?? (same && point === undefined ? plan.center_lng : null),
          });
        } finally {
          set(false);
        }
      }}
    >
      <div className="row">
        {(['travel', 'date'] as const).map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={v === vibe}
            data-theme={v}
            onClick={() => choose(v)}
          >
            {labels[v]}
          </button>
        ))}
      </div>
      <label>
        Tên kế hoạch
        <input
          name="title"
          required
          pattern=".*\S.*"
          maxLength={160}
          defaultValue={plan?.title}
          placeholder="Cuối tuần ở Đà Lạt"
        />
      </label>
      <label>
        Ngày bắt đầu
        <input type="date" name="date" required defaultValue={plan?.start_date || today} />
      </label>
      <PlaceSearch name="destination" initial={plan?.destination_name || ''} plan={plan} pick={pick} />
      <button disabled={pending} className="primary">
        {plan ? 'Lưu thay đổi' : 'Tạo kế hoạch'}
      </button>
    </form>
  );
}
