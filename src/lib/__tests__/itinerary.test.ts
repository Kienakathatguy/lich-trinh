import { expect, test } from 'vitest';
import { newStop, safeNext } from '../types';
import {
  autoReflowTimes,
  detectOverlaps,
  formatActivityTime,
  groupActivitiesByDay,
  isOvernight,
  moveDay,
  reorderWithinDay,
  exportPlanToMarkdown,
} from '../itinerary';
import { importHashShare } from '../legacy/importHashShare';
const a = {
  ...newStop(),
  title: 'Đà Lạt',
  start_time: '2026-12-31T21:00',
  end_time: '2027-01-01T01:30',
};
const b = { ...a, id: 'b', start_time: '2026-12-31T20:00', end_time: a.start_time };
test('days and overnight', () => {
  expect(isOvernight(a)).toBe(true);
  expect(formatActivityTime(a)).toBe('21:00 – 01:30 (+1)');
  const c = moveDay(a, '2027-01-02');
  expect(c.end_time).toBe('2027-01-03T01:30');
  expect(groupActivitiesByDay([c, a], '2026-12-31').map((d) => d.label)).toEqual([
    'Ngày 1 (31/12)',
    'Ngày 3 (02/01)',
  ]);
});
test('overlaps include nested and overnight, touching endpoints are safe', () => {
  expect(detectOverlaps([a, b]).size).toBe(0);
  expect(
    detectOverlaps([a, { ...b, start_time: '2027-01-01T00:05', end_time: '2027-01-01T01:00' }]),
  ).toEqual(new Set([a.id, b.id]));
});
test('drag reflow preserves duration', () => {
  const { reordered, hasTimeInversion } = reorderWithinDay([b, a], 0, 1);
  expect(hasTimeInversion).toBe(true);
  expect(autoReflowTimes(reordered)[1]).toMatchObject({
    start_time: '2027-01-01T01:45',
    end_time: '2027-01-01T02:45',
    sort_order: 1,
  });
});
test('UTF-8 legacy link and Markdown', () => {
  const data = {
    title: 'Hẹn hò ☕',
    date: '2026-12-31',
    activities: [{ title: a.title, start: a.start_time, end: a.end_time }],
  };
  const legacy = importHashShare('#share=' + Buffer.from(JSON.stringify(data)).toString('base64'));
  expect(legacy.p_title).toBe(data.title);
  expect(legacy.p_rows[0].title).toBe(a.title);
  expect(
    exportPlanToMarkdown(
      {
        id: a.id,
        title: 'Hẹn',
        vibe: 'date',
        destination_name: null,
        center_lat: null,
        center_lng: null,
        start_date: data.date,
      },
      [a],
      [],
    ),
  ).toContain('Đà Lạt');
  expect(() => importHashShare('#share=###')).toThrow();
});
test('auth redirect only accepts local application paths', () => {
  expect(safeNext('/invite/abc')).toBe('/invite/abc');
  for (const url of ['//evil.test', '/\\evil.test', '/share/%2f%2fevil.test'])
    expect(safeNext(url)).toBe('/');
});
