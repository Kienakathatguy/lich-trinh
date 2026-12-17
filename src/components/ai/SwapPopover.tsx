'use client';
import { useState } from 'react';
import type { Activity, AiOptions } from '@/lib/types';
import { request, describe, patch, fallback, type Apply } from './request';
import { Modal } from '../ui';
import { StopPreview } from './DraftDiffPreview';
const preferences = { closer: 'Gần đây', cheaper: 'Rẻ hơn', romantic: 'Lãng mạn hơn' };
export default function SwapPopover({
  id,
  row,
  rows,
  apply,
  close,
}: {
  id: string;
  row: Activity;
  rows: Activity[];
  apply: Apply;
  close: () => void;
}) {
  const [options, set] = useState<AiOptions>(),
    [status, report] = useState(''),
    [pending, wait] = useState(false);
  async function find(preference: string) {
    wait(true);
    set(undefined);
    report('Đang tìm địa điểm trong bán kính 3 km…');
    try {
      set(await request('swap', { planId: id, activityId: row.id, preference }));
      report('');
    } catch (error) {
      report(describe(error));
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title={'Đổi gợi ý · ' + row.title} close={close}>
      <div className="row">
        {Object.entries(preferences).map(([k, v]) => (
          <button key={k} disabled={pending} onClick={() => find(k)}>
            {v}
          </button>
        ))}
      </div>
      <p aria-live="polite">{status}</p>
      {options?.fallbackUsed && <p className="notice">{fallback}</p>}
      {options?.alternatives.map((activity) => (
        <section key={activity.id} className="paper stack">
          <StopPreview a={activity} />
          <button
            onClick={async () => {
              if (await apply(patch(rows, [{ op: 'replace', target_id: row.id, activity, reason: '' }])))
                close();
            }}
          >
            Chọn địa điểm này
          </button>
        </section>
      ))}
    </Modal>
  );
}
