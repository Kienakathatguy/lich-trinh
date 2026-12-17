'use client';
import { useEffect, useState } from 'react';
import { client } from '@/lib/supabase/client';
import { Modal, useToast } from './ui';
export default function ShareModal({ id, close }: { id: string; close: () => void }) {
  const [links, set] = useState<{ view: string; edit: string }>(),
    toast = useToast();
  const [pending, setPending] = useState(false);
  async function load(which: string) {
    setPending(true);
    const { data, error } = await client().rpc('rotate_plan_tokens', { p_plan_id: id, p_which: which });
    setPending(false);
    if (error) return toast('Không lấy được liên kết.');
    set(data);
  }
  useEffect(() => {
    void load('read');
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal title="Chia sẻ kế hoạch" close={close}>
      <p>Chỉ hai tài khoản được cấp quyền mới mở được các liên kết này.</p>
      {links ? (
        (['view', 'edit'] as const).map((k) => {
          const link = location.origin + (k === 'view' ? '/share/' : '/invite/') + links[k];
          return (
            <section className="stack" key={k}>
              <label>
                {k === 'view' ? 'Liên kết chỉ xem' : 'Mời cùng chỉnh sửa'}
                <input readOnly value={link} onFocus={(e) => e.target.select()} />
              </label>
              <div className="row">
                <button
                  disabled={pending}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                    } catch {
                      window.prompt('Sao chép liên kết', link);
                    }
                  }}
                >
                  Sao chép
                </button>
                <button
                  disabled={pending}
                  onClick={() => {
                    if (confirm('Liên kết cũ sẽ hết hiệu lực. Tạo lại liên kết?')) void load(k);
                  }}
                >
                  Tạo lại liên kết mới
                </button>
              </div>
            </section>
          );
        })
      ) : (
        <p>{pending ? 'Đang tải…' : 'Không lấy được liên kết.'}</p>
      )}
    </Modal>
  );
}
