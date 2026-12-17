import PlaceSearch from '../map/PlaceSearch';
import type { Plan, GeoPlace } from '@/lib/types';
import { useState } from 'react';
import { Modal } from '../ui';
import { activity, categories, type Activity } from '@/lib/types';
export default function ActivityModal({
  row,
  close,
  save,
  plan,
}: {
  row: Activity;
  plan: Plan;
  close: () => void;
  save: (a: Activity) => Promise<boolean>;
}) {
  const [point, pick] = useState<GeoPlace | null>(),
    [address, setAddress] = useState(row.address);
  const [error, setError] = useState(''),
    [pending, setPending] = useState(false);
  return (
    <Modal title={row.updated_at ? 'Sửa hoạt động' : 'Thêm hoạt động'} close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          const moved = fields.location_name !== row.location_name || fields.address !== row.address;
          const result = activity.safeParse({
            ...row,
            ...fields,
            budget: Number(fields.budget),
            ...(point
              ? { lat: point.lat, lng: point.lng, place_verified: true }
              : moved || point === null
                ? { place_verified: false, lat: null, lng: null }
                : {}),
            source_url: moved && fields.source_url === row.source_url ? '' : fields.source_url,
          });
          if (!result.success)
            return setError('Kiểm tra tên, giờ kết thúc, chi phí và liên kết đặt chỗ.');
          setPending(true);
          if (await save(result.data)) close();
          else setError('Chưa lưu được. Hãy kiểm tra lịch trình.');
          setPending(false);
        }}
      >
        <label>
          Tên hoạt động
          <input required name="title" maxLength={160} defaultValue={row.title} />
        </label>
        <div className="pair">
          <label>
            Bắt đầu
            <input type="datetime-local" required name="start_time" defaultValue={row.start_time} />
          </label>
          <label>
            Kết thúc
            <input required type="datetime-local" name="end_time" defaultValue={row.end_time} />
          </label>
        </div>
        <div className="pair">
          <label>
            Danh mục
            <select name="category" defaultValue={row.category}>
              {Object.entries(categories).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Chi phí (đồng)
            <input type="number" name="budget" defaultValue={row.budget} min="0" max="2147483647" />
          </label>
        </div>
        <PlaceSearch
          plan={plan}
          name="location_name"
          initial={row.location_name}
          pick={(p) => {
            pick(p);
            setAddress(p?.address || '');
          }}
        />
        <label>
          Địa chỉ
          <input
            name="address"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              pick(null);
            }}
          />
        </label>
        <label>
          Phương tiện
          <select name="travel_mode" defaultValue={row.travel_mode}>
            <option value="driving">Ô tô</option>
            <option value="walking">Đi bộ</option>
            <option value="motorbike">Xe máy</option>
          </select>
        </label>
        <label>
          Liên kết đặt chỗ hoặc thực đơn
          <input type="url" name="booking_url" defaultValue={row.booking_url} />
        </label>
        <label>
          Link nguồn tham khảo
          <input type="url" name="source_url" defaultValue={row.source_url} />
        </label>
        <label>
          Mã đặt chỗ
          <input name="reservation_code" defaultValue={row.reservation_code} />
        </label>
        <label>
          Ghi chú
          <textarea name="notes" defaultValue={row.notes} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={pending} className="primary">
          Lưu hoạt động
        </button>
      </form>
    </Modal>
  );
}
