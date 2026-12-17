'use client';
import { useState } from 'react';
import type { Plan, AiDraft } from '@/lib/types';
import { money } from '@/lib/itinerary';
import { type Apply, request, describe, fallback } from './request';
import { StopPreview } from './DraftDiffPreview';
export default function AiGeneratorCard({
  plan,
  empty,
  apply,
}: {
  plan: Plan;
  empty: boolean;
  apply: Apply;
}) {
  const [draft, set] = useState<AiDraft>(),
    [status, report] = useState(''),
    [pending, wait] = useState(false);
  return (
    <details className="paper ai" open={empty}>
      <summary>Lên kế hoạch với AI</summary>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const brief = String(new FormData(e.currentTarget).get('brief')).trim();
          wait(true);
          set(undefined);
          report('Đang đọc yêu cầu…');
          try {
            set(
              await request(
                'generate',
                { planId: plan.id, brief, date: plan.start_date, vibe: plan.vibe },
                report,
              ),
            );
            report('Bản nháp đã sẵn sàng.');
          } catch (err) {
            report(describe(err));
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Bạn muốn đi đâu, cùng ai và với ngân sách bao nhiêu?
          <textarea
            name="brief"
            required
            maxLength={2000}
            placeholder="Trạm Tấu trong 3 ngày 2 đêm cho 2 người, ngân sách 3 triệu đồng"
          />
        </label>
        <button disabled={pending} className="primary">
          Tạo lịch trình
        </button>
        <p aria-live="polite">{status}</p>
      </form>
      {draft && (
        <section className="stack">
          <h2>{draft.title}</h2>
          <p>
            Ước tính {money(draft.total)}{' '}
            {draft.targetBudget !== null &&
              ' / ' +
                money(draft.targetBudget) +
                (draft.total > draft.targetBudget ? ' · Vượt ngân sách' : '')}
          </p>
          {draft.fallbackUsed && <p className="notice">{fallback}</p>}
          {draft.activities.map((a) => (
            <div key={a.id} className="paper">
              <StopPreview a={a} />
            </div>
          ))}
          <div className="row">
            <button
              className="primary"
              onClick={async () => {
                if (!empty && !confirm('Thay toàn bộ hoạt động hiện tại bằng lịch trình mới?')) return;
                const { title, destination_name, center_lat, center_lng } = draft;
                if (await apply(draft.activities, { title, destination_name, center_lat, center_lng })) {
                  set(undefined);
                  report('Đã áp dụng lịch trình.');
                }
              }}
            >
              Dùng lịch trình này
            </button>
            <button
              onClick={() => {
                set(undefined);
                report('');
              }}
            >
              Bỏ bản nháp
            </button>
          </div>
        </section>
      )}
    </details>
  );
}
