import { AppError } from '../errors.ts';

// BR-02: chuẩn hóa Unicode NFC, cắt và gộp khoảng trắng; khóa so trùng không phân biệt hoa thường.
export function normalizeDisplayName(raw: string): { display: string; key: string } {
  const display = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  const len = Array.from(display).length;
  if (len < 1 || len > 40 || /\p{C}/u.test(display)) {
    throw new AppError('ERR_VALIDATION', 'Tên gọi phải có 1–40 ký tự.', { field: 'displayName' });
  }
  return { display, key: display.toLowerCase() };
}

export function validateTripName(raw: string): string {
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  const len = Array.from(name).length;
  if (len < 1 || len > 80 || /\p{C}/u.test(name)) {
    throw new AppError('ERR_VALIDATION', 'Tên kèo phải có 1–80 ký tự.', { field: 'name' });
  }
  return name;
}
