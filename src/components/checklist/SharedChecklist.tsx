import type { ChecklistItem } from '@/lib/types';
type Props = {
  items: ChecklistItem[];
  save?: (item: ChecklistItem, action: 'add' | 'update' | 'delete') => Promise<boolean>;
};
export default function SharedChecklist({ items, save }: Props) {
  return (
    <section className="paper stack">
      <h2>Danh sách chuẩn bị</h2>
      {[...new Set(['Đồ cần mang', 'Cần đặt trước', ...items.map((c) => c.section)])].map((section) => (
        <details open key={section}>
          <summary>{section}</summary>
          {items
            .filter((c) => c.section === section)
            .map((c) => (
              <div className="spread" key={c.id}>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={c.is_checked}
                    disabled={!save}
                    onChange={() => save?.({ ...c, is_checked: !c.is_checked }, 'update')}
                  />
                  {c.label}
                </label>
                {save && (
                  <button className="bare danger" onClick={() => save(c, 'delete')}>
                    Xóa
                  </button>
                )}
              </div>
            ))}
          {save && (
            <form
              className="inline"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  label = String(new FormData(form).get('item')).trim();
                if (
                  label &&
                  (await save(
                    {
                      label,
                      section,
                      id: crypto.randomUUID(),
                      is_checked: false,
                      sort_order: items.length,
                    },
                    'add',
                  ))
                )
                  form.reset();
              }}
            >
              <input
                aria-label={'Thêm vào ' + section}
                name="item"
                placeholder="Thêm mục…"
                required
                maxLength={200}
              />
              <button>Thêm</button>
            </form>
          )}
        </details>
      ))}
    </section>
  );
}
