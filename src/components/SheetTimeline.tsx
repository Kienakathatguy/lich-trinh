'use client';
import type { Activity } from '@/lib/types';
import { categories } from '@/lib/types';
import { formatActivityTime, money, shortDate } from '@/lib/itinerary';

export default function SheetTimeline({
  rows,
  edit,
  add,
  remove,
}: {
  rows: Activity[];
  edit?: (row: Activity) => void;
  add?: () => void;
  remove?: (row: Activity) => void;
}) {
  return (
    <article className="paper stack">
      <div className="spread">
        <div>
          <h3>Lịch trình</h3>
          <p className="muted">Đồng bộ với timeline và bản đồ.</p>
        </div>
        {add && (
          <button className="primary" onClick={add}>
            + Thêm hoạt động
          </button>
        )}
      </div>
      <div className="plan-table-scroll">
        <table className="plan-table">
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Thời gian</th>
              <th>Hoạt động</th>
              <th>Danh mục</th>
              <th>Địa điểm</th>
              <th>Chi phí</th>
              <th>Ghi chú / nguồn</th>
              {edit && <th>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{shortDate(row.start_time)}</td>
                <td>{formatActivityTime(row)}</td>
                <td>{row.title}</td>
                <td>{categories[row.category]}</td>
                <td>
                  {[row.location_name, row.address].filter(Boolean).join(' · ')}
                </td>
                <td>{money(row.budget)}</td>
                <td>
                  {row.notes}
                  {row.source_url && (
                    <>
                      {' '}
                      <a
                        href={row.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Nguồn ↗
                      </a>
                    </>
                  )}
                </td>
                {edit && (
                  <td>
                    <div className="row">
                      <button
                        aria-label={'Sửa ' + row.title}
                        onClick={() => edit(row)}
                      >
                        Sửa
                      </button>
                      {remove && (
                        <button
                          aria-label={'Xóa ' + row.title}
                          onClick={() => remove(row)}
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={5}>Tổng chi phí hoạt động</th>
              <th>{money(rows.reduce((sum, row) => sum + row.budget, 0))}</th>
              <th colSpan={edit ? 2 : 1} />
            </tr>
          </tfoot>
        </table>
      </div>
      {!rows.length && <p>Chưa có hoạt động đã xếp giờ.</p>}
    </article>
  );
}
