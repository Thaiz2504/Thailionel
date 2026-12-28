import { AppError } from '../errors.ts';

// BR-04: "hôm nay" tính theo Asia/Ho_Chi_Minh.
export function todayVN(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
const DAY = 86_400_000;
const toDays = (d: string): number => Date.parse(d + 'T00:00:00Z') / DAY;
export const isDate = (d: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(d + 'T00:00:00Z')) &&
  new Date(d + 'T00:00:00Z').toISOString().startsWith(d);

// BR-03: ngày đầu không sau ngày cuối, dài tối đa 90 ngày tính cả hai đầu, ngày đầu không trước hôm nay lúc tạo.
export function validateWindow(start: string, end: string, now: Date): void {
  if (!isDate(start) || !isDate(end))
    throw new AppError('ERR_VALIDATION', 'Ngày không hợp lệ.', { field: 'window' });
  if (start > end)
    throw new AppError('ERR_VALIDATION', 'Ngày đầu phải không sau ngày cuối.', { field: 'window' });
  if (toDays(end) - toDays(start) + 1 > 90)
    throw new AppError('ERR_VALIDATION', 'Khung ngày tối đa 90 ngày.', { field: 'window' });
  if (start < todayVN(now))
    throw new AppError('ERR_VALIDATION', 'Ngày đầu không được trước hôm nay.', { field: 'window' });
}
