'use client';
import { useEffect, useState } from 'react';
import { client } from '@/lib/supabase/client';
import {
  emptyPlanSheet,
  planSheet,
  type PlanSheet,
  calculateBudget,
  isBudgetSection,
  recalculateSheet,
} from '@/lib/planSheet';
import type { Activity } from '@/lib/types';
import { money } from '@/lib/itinerary';
import SheetTimeline from './SheetTimeline';

export default function PlanSheetTable({
  planId,
  editor,
  rows,
  editActivity,
  addActivity,
  removeActivity,
}: {
  planId: string;
  editor: boolean;
  rows: Activity[];
  editActivity?: (row: Activity) => void;
  addActivity?: (title?: string, notes?: string) => void;
  removeActivity?: (row: Activity) => void;
}) {
  const [data, setData] = useState<PlanSheet>();
  const [version, setVersion] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  async function load() {
    const result = await client()
      .from('plan_sheet_data')
      .select('data,version')
      .eq('plan_id', planId)
      .maybeSingle();
    if (result.error) {
      setMessage('Không tải được bảng kế hoạch.');
      return;
    }
    const parsed = planSheet.safeParse(result.data?.data ?? emptyPlanSheet());
    if (!parsed.success) {
      setMessage('Dữ liệu bảng không hợp lệ.');
      return;
    }
    setData(recalculateSheet({
      ...parsed.data,
      note: parsed.data.note.replace('Bảng và timeline có thể chỉnh sửa riêng.', 'Lịch trình hoạt động đồng bộ với timeline; lịch gốc được giữ để tham khảo.'),
    }));
    setVersion(result.data?.version ?? null);
    setMessage('');
  }
  useEffect(() => {
    void load();
  }, [planId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save() {
    if (!data || !planSheet.safeParse(data).success) {
      setMessage('Kiểm tra nội dung bảng.');
      return;
    }
    setSaving(true);
    const calculated = recalculateSheet(data);
    const table = client().from('plan_sheet_data');
    const result = await (
      version === null
        ? table.insert({ plan_id: planId, data: calculated })
        : table
            .update({ data: calculated, version: version + 1 })
            .eq('plan_id', planId)
            .eq('version', version)
    )
      .select('version')
      .maybeSingle();
    setSaving(false);
    if (result.error || !result.data) {
      setMessage('Chưa lưu được. Có thể bảng đã thay đổi ở thiết bị khác.');
      return;
    }
    setVersion(result.data.version);
    setData(calculated);
    setEditing(false);
    setMessage('Đã lưu bảng.');
  }
  if (!data) return <p>{message || 'Đang tải bảng…'}</p>;
  const budget = data.sections.filter(isBudgetSection).map(calculateBudget);
  const preparation = budget.reduce((sum, section) => sum + section.sum, 0);
  const activityCost = rows.reduce((sum, row) => sum + row.budget, 0);
  const incomplete = budget.reduce(
    (sum, section) => sum + section.incomplete,
    0,
  );
  return (
    <section className="stack">
      <div className="spread">
        <div>
          <h2>Bảng kế hoạch</h2>
          <p className="muted">
            Dự toán, lịch trình đồng bộ với timeline và địa điểm tham khảo.
          </p>
        </div>
        {editor && (
          <div className="row">
            {editing ? (
              <>
                <button disabled={saving} onClick={() => void save()}>
                  Lưu bảng
                </button>
                <button
                  disabled={saving}
                  onClick={() => {
                    setEditing(false);
                    void load();
                  }}
                >
                  Hủy
                </button>
              </>
            ) : (
              <button onClick={() => setEditing(true)}>Sửa bảng</button>
            )}
          </div>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {editing ? (
        <label>
          Ghi chú chung
          <textarea
            value={data.note}
            onChange={(e) => setData({ ...data, note: e.target.value })}
          />
        </label>
      ) : (
        data.note && <p className="notice">{data.note}</p>
      )}
      <div className="paper budget-summary">
        <div>
          <small>Chuẩn bị</small>
          <strong>{money(preparation)}</strong>
        </div>
        <div>
          <small>Hoạt động</small>
          <strong>{money(activityCost)}</strong>
        </div>
        <div>
          <small>Tổng dự kiến</small>
          <strong>{money(preparation + activityCost)}</strong>
        </div>
        <p className="muted">
          Chỉ nhập mỗi khoản chi ở một nơi để tránh tính trùng.
          {incomplete > 0 &&
            ` ${incomplete} mục chuẩn bị chưa đủ đơn giá hoặc số lượng.`}
        </p>
      </div>
      <SheetTimeline
        rows={rows}
        edit={editActivity}
        add={addActivity ? () => addActivity() : undefined}
        remove={removeActivity}
      />
      {data.sections.map((section, si) => {
        if (section.title === 'Lịch trình dự kiến')
          return section.rows.length ? (
            <details className="paper" key={si}>
              <summary>Lịch gốc từ Sheet ({section.rows.length} dòng)</summary>
              <p className="muted">
                Lưu nguyên văn để tham khảo. Dùng lịch trình phía trên để chỉnh
                giờ và chi phí.
              </p>
              <div className="plan-table-scroll">
                <table className="plan-table">
                  <thead>
                    <tr>
                      {section.headers.map((header, ci) => (
                        <th key={ci}>{header}</th>
                      ))}
                      {addActivity && <th>Thao tác</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {section.rows.map((row, ri) => (
                      <tr key={ri}>
                        {section.headers.map((_, ci) => (
                          <td key={ci}>{row[ci]?.text}</td>
                        ))}
                        {addActivity && (
                          <td>
                            {row[1]?.text.trim() &&
                              !rows.some(
                                (activity) =>
                                  activity.title.trim() === row[1].text.trim(),
                              ) && (
                                <button
                                  onClick={() =>
                                    addActivity(
                                      row[1].text,
                                      row
                                        .map((cell) => cell.text)
                                        .filter(Boolean)
                                        .join('\n'),
                                    )
                                  }
                                >
                                  Xếp giờ
                                </button>
                              )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ) : null;
        const calculation = isBudgetSection(section)
          ? calculateBudget(section)
          : undefined;
        return (
          <article className="paper stack" key={si}>
            <h3>{section.title}</h3>
            <div className="plan-table-scroll">
              <table className="plan-table">
                <thead>
                  <tr>
                    {section.headers.map((header, ci) => (
                      <th key={ci}>{header}</th>
                    ))}
                    {editing && <th>Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {section.rows.map((row, ri) => (
                    <tr key={ri}>
                      {section.headers.map((header, ci) => {
                        const cell = row[ci] ?? { text: '' };
                        const calculated =
                          calculation && ci === calculation.total;
                        const manual =
                          calculated &&
                          !row[calculation.unit]?.text.trim() &&
                          !row[calculation.quantity]?.text.trim();
                        return (
                          <td key={ci}>
                            {calculated && (!editing || !manual) ? (
                              calculation.amounts[ri] === null ? (
                                '—'
                              ) : (
                                money(calculation.amounts[ri]!)
                              )
                            ) : editing ? (
                              <textarea
                                aria-label={`${header} dòng ${ri + 1}`}
                                value={cell.text}
                                onChange={(e) =>
                                  setData((current) => {
                                    if (!current) return current;
                                    const next = structuredClone(current);
                                    next.sections[si].rows[ri][ci] = {
                                      ...cell,
                                      text: e.target.value,
                                    };
                                    if (
                                      calculation &&
                                      (ci === calculation.unit ||
                                        ci === calculation.quantity)
                                    )
                                      next.sections[si].rows[ri][
                                        calculation.total
                                      ] = { text: '' };
                                    return next;
                                  })
                                }
                              />
                            ) : (
                              <>
                                {cell.text === 'TRUE'
                                  ? '✓'
                                  : cell.text === 'FALSE'
                                    ? '☐'
                                    : cell.text}
                                {cell.url && (
                                  <a
                                    href={cell.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    {' '}
                                    ↗
                                  </a>
                                )}
                                {cell.note && (
                                  <small className="muted">{cell.note}</small>
                                )}
                              </>
                            )}
                          </td>
                        );
                      })}
                      {editing && (
                        <td>
                          <button
                            onClick={() =>
                              setData((current) => {
                                if (!current) return current;
                                const next = structuredClone(current);
                                next.sections[si].rows.splice(ri, 1);
                                return next;
                              })
                            }
                          >
                            Bỏ dòng
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                {calculation && (
                  <tfoot>
                    <tr>
                      <th colSpan={calculation.total}>TỔNG</th>
                      <th>{money(calculation.sum)}</th>
                      <th colSpan={editing ? 2 : 1} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {!section.rows.length && <p>Chưa có mục.</p>}
            {editing && section.rows.length < 300 && (
              <button
                onClick={() =>
                  setData((current) => {
                    if (!current) return current;
                    const next = structuredClone(current);
                    next.sections[si].rows.push(
                      section.headers.map(() => ({ text: '' })),
                    );
                    return next;
                  })
                }
              >
                + Thêm dòng
              </button>
            )}
          </article>
        );
      })}
    </section>
  );
}
