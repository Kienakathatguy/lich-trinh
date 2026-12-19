import { z } from 'zod';
import { link } from './types';

export const sheetCell = z.object({
  text: z.string().max(12000),
  url: link.optional(),
  note: z.string().max(12000).optional(),
});
export const sheetSection = z.object({
  title: z.string().max(120),
  headers: z.array(z.string().max(120)).min(1).max(21),
  rows: z.array(z.array(sheetCell).max(21)).max(300),
});
export const planSheet = z.object({
  note: z.string().max(1000),
  sections: z.array(sheetSection).max(8),
});
export type PlanSheet = z.infer<typeof planSheet>;

/** VND written as plain digits, Vietnamese grouping, or shorthand k/triệu. */
export function parsePrice(value: string): number | null {
  const text = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(?:₫|đồng|vnd|đ)$/u, '');
  if (!text) return null;
  const suffix = text.match(/^(\d+(?:[.,]\d+)?)(k|nghìn|triệu)$/u);
  if (suffix) {
    const amount =
      Number(suffix[1].replace(',', '.')) *
      (suffix[2] === 'triệu' ? 1000000 : 1000);
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
  }
  if (!/^\d+$|^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(text))
    return null;
  const amount = Number(text.replace(/[.,]/g, ''));
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

function parseQuantity(value: string): number | null {
  const text = value.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return null;
  const amount = Number(text.replace(',', '.'));
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export const isBudgetSection = (section: PlanSheet['sections'][number]) =>
  section.headers.includes('Đơn giá') &&
  section.headers.includes('Số lượng') &&
  section.headers.includes('Thành tiền');
export const isTotalRow = (
  row: PlanSheet['sections'][number]['rows'][number],
) => row[0]?.text.trim().toLocaleUpperCase('vi') === 'TỔNG';

export function lineAmount(
  unit: string,
  quantity: string,
  manual: string,
): number | null {
  if (!unit.trim() && !quantity.trim()) return parsePrice(manual);
  const prices = unit.split('\n').map(parsePrice);
  const quantities = quantity.split('\n').map(parseQuantity);
  if (
    prices.length !== quantities.length ||
    prices.some((v) => v === null) ||
    quantities.some((v) => v === null)
  )
    return null;
  const amount = Math.round(
    prices.reduce<number>((sum, price, i) => sum + price! * quantities[i]!, 0),
  );
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

export function calculateBudget(section: PlanSheet['sections'][number]) {
  const unit = section.headers.indexOf('Đơn giá');
  const quantity = section.headers.indexOf('Số lượng');
  const total = section.headers.indexOf('Thành tiền');
  const amounts = section.rows.map((row) =>
    isTotalRow(row)
      ? null
      : lineAmount(
          row[unit]?.text ?? '',
          row[quantity]?.text ?? '',
          row[total]?.text ?? '',
        ),
  );
  const sum = amounts.reduce<number>((acc, amount) => acc + (amount ?? 0), 0);
  const incomplete = section.rows.filter(
    (row, i) =>
      !isTotalRow(row) &&
      row.some(
        (cell, j) =>
          j > 0 &&
          j !== total &&
          cell.text.trim() &&
          !['TRUE', 'FALSE'].includes(cell.text),
      ) &&
      amounts[i] === null,
  ).length;
  return { amounts, sum, incomplete, unit, quantity, total };
}

export function recalculateSheet(data: PlanSheet): PlanSheet {
  return {
    ...data,
    sections: data.sections.map((section) => {
      if (!isBudgetSection(section)) return section;
      const result = calculateBudget(section);
      const rows = section.rows
        .filter((row) => !isTotalRow(row))
        .map((row) =>
          section.headers.map((_, j) =>
            j === result.total
              ? {
                  ...row[j],
                  text:
                    result.amounts[section.rows.indexOf(row)]?.toString() ?? '',
                }
              : (row[j] ?? { text: '' }),
          ),
        );
      return { ...section, rows };
    }),
  };
}

export const emptyPlanSheet = (): PlanSheet => ({
  note: '',
  sections: [
    {
      title: 'Dự toán & chuẩn bị',
      headers: [
        'Nhóm',
        'Tên',
        'Chi tiết',
        'Đơn giá',
        'Số lượng',
        'Thành tiền',
        'Checklist',
      ],
      rows: [],
    },
    {
      title: 'Lịch trình dự kiến',
      headers: ['Thời gian', 'Lịch trình', 'Chi tiết', 'Rating', 'Ghi chú'],
      rows: [],
    },
    {
      title: 'Địa điểm tham khảo',
      headers: [
        'Dịch vụ',
        'Tên',
        'Địa chỉ',
        'Giờ mở cửa',
        'Đơn giá',
        'Review',
        'Rating',
      ],
      rows: [],
    },
  ],
});
