// Cookie phiên thành viên đặt riêng cho từng kèo: ck_s_<mã kèo>. Server chỉ đọc cookie của kèo đang gọi.
export const SESSION_COOKIE_MAX_AGE = 90 * 86_400;
export const sessionCookieName = (tripId: string): string => 'ck_s_' + tripId;

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim() || undefined;
  }
  return undefined;
}

export function setSessionCookie(tripId: string, token: string, secure: boolean): string {
  return `${sessionCookieName(tripId)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_COOKIE_MAX_AGE}${secure ? '; Secure' : ''}`;
}
export function clearSessionCookie(tripId: string, secure: boolean): string {
  return `${sessionCookieName(tripId)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

// Phiên đăng nhập của người tổ chức (Supabase). Đặt bởi server sau khi xác minh liên kết, không bao giờ để trình duyệt gọi thẳng dịch vụ xác thực.
export const ORG_ACCESS_COOKIE = 'ck_at';
export const ORG_REFRESH_COOKIE = 'ck_rt';
const ORG_REFRESH_MAX_AGE = 30 * 86_400;
const base = (secure: boolean) => `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;

export function setOrgSessionCookies(
  t: { accessToken: string; refreshToken: string; expiresIn: number },
  secure: boolean,
): string[] {
  return [
    `${ORG_ACCESS_COOKIE}=${t.accessToken}; ${base(secure)}; Max-Age=${t.expiresIn}`,
    `${ORG_REFRESH_COOKIE}=${t.refreshToken}; ${base(secure)}; Max-Age=${ORG_REFRESH_MAX_AGE}`,
  ];
}
export function clearOrgSessionCookies(secure: boolean): string[] {
  return [
    `${ORG_ACCESS_COOKIE}=; ${base(secure)}; Max-Age=0`,
    `${ORG_REFRESH_COOKIE}=; ${base(secure)}; Max-Age=0`,
  ];
}
