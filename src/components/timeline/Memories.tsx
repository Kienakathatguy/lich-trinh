'use client';
import { useState } from 'react';
import { client } from '@/lib/supabase/client';
import { compress } from '@/lib/imageCompress';
import { Modal, useToast } from '../ui';
export type Gallery = { planId: string; userId: string; editor: boolean };
type Photo = { id: string; storage_path: string; url: string; caption: string };
export default function Memories({ gallery, activityId }: { gallery: Gallery; activityId: string }) {
  const { planId, userId, editor } = gallery;
  const [photos, set] = useState<Photo[]>([]),
    [current, open] = useState<Photo>(),
    [busy, wait] = useState(false),
    [message, report] = useState('');
  const toast = useToast();
  const db = client(),
    bucket = db.storage.from('memories');
  async function load() {
    const { data, error } = await db
      .from('activity_photos')
      .select('id,storage_path,caption')
      .eq('plan_id', planId)
      .eq('activity_id', activityId)
      .order('created_at');
    if (error) return report('Không tải được ảnh.');
    if (!data.length) {
      set([]);
      report('Chưa có ảnh.');
      return;
    }
    const signed = await bucket.createSignedUrls(
      data.map((p) => p.storage_path),
      3600,
    );
    if (signed.error) return report('Không mở được ảnh.');
    report('');
    set(
      data.flatMap((p, i) =>
        signed.data[i]?.signedUrl ? [{ ...p, url: signed.data[i].signedUrl }] : [],
      ),
    );
  }
  async function upload(file: File) {
    wait(true);
    try {
      const path = [planId, activityId, crypto.randomUUID() + '.webp'].join('/');
      const blob = await compress(file);
      const { error } = await bucket.upload(path, blob, { contentType: 'image/webp' });
      if (error) throw error;
      const saved = await db
        .from('activity_photos')
        .insert({ plan_id: planId, activity_id: activityId, storage_path: path, uploaded_by: userId });
      if (saved.error) {
        await bucket.remove([path]);
        throw saved.error;
      }
      await load();
    } catch {
      report('Không lưu được ảnh. Vui lòng thử lại.');
    } finally {
      wait(false);
    }
  }
  async function remove(photo: Photo) {
    if (!confirm('Xóa ảnh này?')) return;
    wait(true);
    const { error } = await bucket.remove([photo.storage_path]);
    if (error) toast('Không thể xóa ảnh.');
    else {
      const result = await db.from('activity_photos').delete().eq('id', photo.id);
      if (result.error) report('Không thể cập nhật danh sách ảnh.');
      else await load();
    }
    wait(false);
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>Kỷ niệm (Ảnh)</summary>
      <div className="stack">
        {editor && (
          <label>
            Thêm ảnh
            <input
              type="file"
              disabled={busy}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = '';
              }}
            />
          </label>
        )}
        <p aria-live="polite">{busy ? 'Đang xử lý ảnh…' : message}</p>
        <div className="row">
          {photos.map((p) => (
            <div key={p.id}>
              <button className="thumb" onClick={() => open(p)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt={p.caption || 'Xem ảnh kỷ niệm'} src={p.url} />
              </button>
              {editor && (
                <button disabled={busy} className="bare danger" onClick={() => remove(p)}>
                  Xóa ảnh
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      {current && (
        <Modal title="Ảnh kỷ niệm" close={() => open(undefined)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={current.caption || 'Ảnh kỷ niệm'} src={current.url} />
        </Modal>
      )}
    </details>
  );
}
