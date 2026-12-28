import { AppError } from '../errors.ts';
import { isDate } from './window.ts';

const cpLen = (s: string): number => [...s].length;
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F]/; // cho phép xuống dòng trong ghi chú

// Chuẩn hóa NFC, cắt đầu cuối, đếm theo ký tự Unicode (khớp char_length của PostgreSQL).
export function cleanText(raw: string, field: string, min: number, max: number): string {
  const s = raw.normalize('NFC').trim();
  if (CONTROL.test(s)) throw new AppError('ERR_VALIDATION', `${field} chứa ký tự không hợp lệ.`, { field });
  const n = cpLen(s);
  if (n < min || n > max)
    throw new AppError('ERR_VALIDATION', `${field} phải dài ${min}–${max} ký tự.`, { field });
  return s;
}

export function intInRange(v: number, field: string, min: number, max: number): number {
  if (!Number.isInteger(v) || v < min || v > max)
    throw new AppError('ERR_VALIDATION', `${field} phải là số nguyên từ ${min} đến ${max}.`, { field });
  return v;
}

// Thời điểm phải là chuỗi ISO có múi giờ (Z hoặc +hh:mm), để không phụ thuộc giờ máy chủ.
export function parseInstant(raw: string, field: string): Date {
  const localDate =
    /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.exec(
      raw,
    )?.[1];
  if (!localDate || !isDate(localDate))
    throw new AppError('ERR_VALIDATION', `${field} không hợp lệ.`, { field });
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new AppError('ERR_VALIDATION', `${field} không hợp lệ.`, { field });
  return d;
}

const MIN = 60_000,
  DAY = 86_400_000;
// BR-10 / BR-28: hạn bầu cách hiện tại từ 10 phút đến 30 ngày (gồm cả hai đầu).
export function validateVoteDeadline(d: Date, now: Date): void {
  const diff = d.getTime() - now.getTime();
  if (diff < 10 * MIN || diff > 30 * DAY)
    throw new AppError('ERR_VALIDATION', 'Hạn bầu phải cách hiện tại từ 10 phút đến 30 ngày.', {
      field: 'voteDeadline',
    });
}
