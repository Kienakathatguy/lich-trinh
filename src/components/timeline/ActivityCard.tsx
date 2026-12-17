import Memories, { type Gallery } from './Memories';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { type Activity, categories } from '@/lib/types';
import { formatActivityTime, money } from '@/lib/itinerary';
import { googleMapsUrl } from '@/lib/geo/deepLinks';
import { useToast } from '../ui';
export type Controls = {
  gallery?: Gallery;
  swap: (row: Activity) => void;
  optimize: (row: Activity) => void;
  active: string;
  focusPin: (id: string, open?: boolean) => void;
  edit?: (a: Activity) => void;
  remove?: (a: Activity) => void;
};
export default function ActivityCard({
  a,
  overlap,
  edit,
  remove,
  active,
  focusPin,
  swap,
  optimize,
  gallery,
}: Controls & { a: Activity; overlap: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: a.id, disabled: !edit });
  const toast = useToast();
  return (
    <article
      onMouseEnter={() => focusPin(a.id)}
      id={'stop-' + a.id}
      ref={setNodeRef}
      className={
        'paper stop stack ' +
        (active === a.id ? 'highlight ' : '') +
        (overlap ? 'conflict ' : '') +
        (isDragging ? 'dragging' : '')
      }
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="spread">
        <div className="row">
          {edit && (
            <button
              ref={setActivatorNodeRef}
              className="handle bare"
              {...attributes}
              {...listeners}
              aria-label={'Di chuyển ' + a.title}
            >
              <GripVertical size={16} />
            </button>
          )}
          <time>{formatActivityTime(a).replace('(+1)', '(+1 ngày)')}</time>
        </div>
        <strong>{money(a.budget)}</strong>
      </div>
      <h3>
        {categories[a.category].split(' ')[0]} {a.title}
      </h3>
      {(a.location_name || a.address) && (
        <p>
          {a.lat !== null ? (
            <button className="bare" onClick={() => focusPin(a.id, true)}>
              {[a.location_name, a.address].filter(Boolean).join(' · ')}
            </button>
          ) : (
            [a.location_name, a.address].filter(Boolean).join(' · ')
          )}
          <br />
          {a.place_verified ? '✓ Đã xác minh vị trí' : '⚠ Cần kiểm tra địa chỉ'}
        </p>
      )}
      {a.notes && <p className="notes">{a.notes}</p>}
      <div className="row">
        <a href={googleMapsUrl(a)} target="_blank" rel="noopener noreferrer">
          Mở Google Maps ↗
        </a>
        {a.source_url && (
          <a href={a.source_url} target="_blank" rel="noopener noreferrer">
            Nguồn ↗
          </a>
        )}
        {a.booking_url && (
          <a href={a.booking_url} target="_blank" rel="noopener noreferrer">
            Đặt chỗ ↗
          </a>
        )}
        {a.reservation_code && (
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(a.reservation_code);
                toast('Đã sao chép mã đặt chỗ.');
              } catch {
                window.prompt('Mã đặt chỗ', a.reservation_code);
              }
            }}
          >
            Mã {a.reservation_code}
          </button>
        )}
      </div>
      {edit && (
        <div className="row">
          <button onClick={() => swap(a)}>Đổi gợi ý</button>
          <button onClick={() => optimize(a)}>Tối ưu giờ</button>
          <button onClick={() => edit(a)}>Sửa</button>
          <button className="danger bare" onClick={() => remove?.(a)}>
            Xóa
          </button>
        </div>
      )}
      {gallery && <Memories gallery={gallery} activityId={a.id} />}
    </article>
  );
}
