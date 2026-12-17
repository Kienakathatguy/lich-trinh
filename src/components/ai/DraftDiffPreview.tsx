import type { AiChanges, Activity } from '@/lib/types';
import { money, formatActivityTime } from '@/lib/itinerary';
import { fallback } from './request';
export function StopPreview({ a }: { a: Activity }) {
  return (
    <div>
      <strong>{a.title}</strong>
      <p>
        {a.start_time.slice(0, 10)} · {formatActivityTime(a)} · {money(a.budget)}
      </p>
      <p>
        {a.location_name} {a.address}
      </p>
      <p>{a.notes}</p>
      <small>{a.place_verified ? '✓ Đã xác minh vị trí' : '⚠ Cần kiểm tra địa chỉ'}</small>{' '}
      {a.source_url && (
        <a href={a.source_url} target="_blank" rel="noopener noreferrer">
          Nguồn ↗
        </a>
      )}
    </div>
  );
}
export default function DraftDiffPreview({ changes, rows }: { changes: AiChanges; rows: Activity[] }) {
  return (
    <div className="stack">
      <h3>{changes.summary}</h3>
      {changes.fallbackUsed && <p className="notice">{fallback}</p>}
      {changes.ops.map((op, i) => {
        const old = op.op === 'add' ? null : rows.find((a) => a.id === op.target_id);
        return (
          <section key={i} className={'diff ' + op.op}>
            <strong>
              {op.op === 'add'
                ? '+ Thêm mới'
                : op.op === 'remove'
                  ? 'Bỏ ' + old?.title
                  : op.op === 'replace'
                    ? old?.title + ' → ' + op.activity.title
                    : old?.title}
            </strong>
            {op.op === 'update_time' && old && (
              <p>
                {old.start_time.replace('T', ' ')} – {old.end_time.slice(11)} →{' '}
                {op.start_time.replace('T', ' ')} – {op.end_time.slice(11)}
              </p>
            )}
            {'activity' in op && <StopPreview a={op.activity} />}
            {'reason' in op && <p>{op.reason}</p>}
          </section>
        );
      })}
    </div>
  );
}
