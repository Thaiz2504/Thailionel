// UC-01 nghiệm thu: địa chỉ chuyển hướng trỏ ra ngoài tên miền bị bỏ qua. Chỉ nhận đường dẫn nội bộ.
const ORIGIN = 'http://internal.invalid';

export function safeNextPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || raw.length > 300) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback; // ký tự điều khiển và dấu gạch ngược: trình duyệt coi như "/"
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  let u: URL;
  try {
    u = new URL(raw, ORIGIN);
  } catch {
    return fallback;
  }
  if (u.origin !== ORIGIN) return fallback;
  const out = u.pathname + u.search + u.hash;
  return out.startsWith('//') ? fallback : out; // "/..//evil.com" chuẩn hóa thành "//evil.com"
}
