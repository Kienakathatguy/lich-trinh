import { matchPlanningSource } from '../sources';
import { patch } from '../../../components/ai/request';
import { test, expect } from 'vitest';
import { intent, locate, schedule } from '../verifier';
import { newStop } from '../../types';
const anchor = { lat: 21.47, lng: 104.38 };
const saPa = { lat: 22.336, lng: 103.843 };
const stop = {
  ...newStop(),
  title: 'Đi dạo',
  start_time: '2026-12-20T09:00',
  end_time: '2026-12-20T10:00',
};
test('reject Sa Pa for Trạm Tấu, allow transport', () => {
  expect(locate(stop, anchor, saPa, [])).toMatchObject({ lat: null, lng: null, place_verified: false });
  expect(locate({ ...stop, category: 'transport' }, anchor, saPa, []).place_verified).toBe(true);
  expect(locate(stop, anchor, anchor, []).place_verified).toBe(true);
  expect(locate(stop, undefined, saPa, []).place_verified).toBe(false);
});
test('shift anchor date and resolve conflicts preserving duration', () => {
  const rows = schedule([stop, { ...stop, id: crypto.randomUUID() }], '2027-02-28');
  expect(rows[0].start_time).toBe('2027-02-28T09:00');
  expect(rows[1].start_time).toBe(rows[0].end_time);
  expect(rows[1].end_time).toBe('2027-02-28T11:00');
});
test('targeted dinner change preserves other stops', () => {
  const dinner = { ...stop, id: crypto.randomUUID(), title: 'Bữa tối' };
  const next = patch(
    [stop, dinner],
    [
      {
        op: 'replace',
        target_id: dinner.id,
        activity: { ...dinner, title: 'Cơm bình dân' },
        reason: 'Rẻ hơn',
      },
    ],
  );
  expect(next[0]).toBe(stop);
  expect(next[1].title).toBe('Cơm bình dân');
});
test('VND with grouping separators', () =>
  expect(intent('3 ngày 2 đêm, ngân sách 3.000.000 đồng').budget_vnd).toBe(3000000));
test('Vietnamese intent', () =>
  expect(intent('Lên plan đi Trạm Tấu trong 3 ngày 2 đêm cho 2 người, ngân sách 3 triệu')).toMatchObject(
    { destination: 'Trạm Tấu', num_days: 3, party_size: 2, budget_vnd: 3000000 },
  ));

test('matches a Tavily source when Groq omits or invents the link', () => {
  const url = 'https://example.org/dai-noi-hue';
  const sources = [{ url, title: 'Giờ mở cửa Đại Nội Huế', content: 'Giá vé 200.000 đồng.' }];
  expect(matchPlanningSource('Đại Nội Huế', '', sources)).toBe(url);
  expect(matchPlanningSource('Đại Nội Huế', 'https://example.org/invented', sources)).toBe(url);
  expect(matchPlanningSource('Lăng Tự Đức', url, sources)).toBe('');
  expect(matchPlanningSource('Quán cà phê gần Đại Nội Huế', url, sources)).toBe('');
});
