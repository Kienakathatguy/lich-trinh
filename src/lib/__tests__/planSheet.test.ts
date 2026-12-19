import { expect, test } from 'vitest';
import {
  calculateBudget,
  emptyPlanSheet,
  lineAmount,
  parsePrice,
  recalculateSheet,
} from '../planSheet';

test('calculates Vietnamese currency and multiline quantities without guessing missing values', () => {
  expect(parsePrice('20.000 ₫')).toBe(20000);
  expect(parsePrice('1,5 triệu')).toBe(1500000);
  expect(parsePrice('100k/người')).toBeNull();
  expect(lineAmount('20.000', '2', '')).toBe(40000);
  expect(lineAmount('20k\n30k', '2\n3', '')).toBe(130000);
  expect(lineAmount('50.000', '', '0')).toBeNull();
  expect(lineAmount('', '', '30.000')).toBe(30000);
});

test('recomputes budget rows and excludes the original total to avoid duplicate accounting', () => {
  const plan = emptyPlanSheet();
  const row = (...values: string[]) => values.map((text) => ({ text }));
  plan.sections[0].rows = [
    row('Ăn uống', 'Mẫu', '', '20.000', '2', '1', 'FALSE'),
    row('Di chuyển', 'Mẫu 2', '', '', '', '30.000', 'FALSE'),
    row('TỔNG', '', '', '', '', '999999', ''),
  ];
  expect(calculateBudget(plan.sections[0]).sum).toBe(70000);
  const saved = recalculateSheet(plan).sections[0];
  expect(saved.rows).toHaveLength(2);
  expect(saved.rows[0][5].text).toBe('40000');
  expect(calculateBudget(saved).sum).toBe(70000);
});
