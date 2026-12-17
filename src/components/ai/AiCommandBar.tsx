'use client';
import { useState } from 'react';
import type { Activity, AiChanges } from '@/lib/types';
import { request, describe, patch, type Apply } from './request';
import DraftDiffPreview from './DraftDiffPreview';
export default function AiCommandBar({
  id,
  selected,
  rows,
  apply,
}: {
  id: string;
  selected: string;
  rows: Activity[];
  apply: Apply;
}) {
  const [changes, set] = useState<AiChanges>(),
    [status, report] = useState(''),
    [pending, wait] = useState(false);
  return (
    <section className="paper stack">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          report('Đang tìm phương án…');
          set(undefined);
          try {
            set(
              await request('refine', {
                planId: id,
                instruction: new FormData(e.currentTarget).get('instruction'),
                selectedDay: selected || undefined,
              }),
            );
            report('');
          } catch (error) {
            report(describe(error));
          } finally {
            wait(false);
          }
        }}
      >
        <label htmlFor="ai-command">
          Yêu cầu AI chỉnh sửa {selected ? 'ngày đã chọn' : 'lịch trình'}
        </label>
        <span className="inline">
          <input
            id="ai-command"
            name="instruction"
            required
            maxLength={1000}
            placeholder="Đổi bữa tối ngày 1 sang quán bình dân hơn"
          />
          <button disabled={pending}>Gợi ý</button>
        </span>
      </form>
      <p aria-live="polite">{status}</p>
      {changes && (
        <>
          <DraftDiffPreview rows={rows} changes={changes} />
          <div className="row">
            <button
              className="primary"
              onClick={async () => {
                if (await apply(patch(rows, changes.ops))) set(undefined);
              }}
            >
              Áp dụng thay đổi
            </button>
            <button onClick={() => set(undefined)}>Hủy</button>
          </div>
        </>
      )}
    </section>
  );
}
