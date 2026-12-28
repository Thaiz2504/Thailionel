import type { AuthService } from '../auth/service.ts';
import { ORG_ACCESS_COOKIE, ORG_REFRESH_COOKIE, readCookie, setOrgSessionCookies } from './cookies.ts';
import type { AuthProvider } from './types.ts';

export function sessionAuthProvider(service: AuthService, secure: boolean): AuthProvider {
  const pending = new Map<string, ReturnType<AuthService['refresh']>>();

  function refresh(token: string) {
    const request = pending.get(token);
    if (request) return request;
    const started = service.refresh(token).finally(() => pending.delete(token));
    pending.set(token, started);
    return started;
  }

  return {
    async identify(req) {
      const header = req.headers.get('cookie');
      const at = readCookie(header, ORG_ACCESS_COOKIE),
        rt = readCookie(header, ORG_REFRESH_COOKIE);
      if (!at && !rt) return undefined;
      if (at) {
        const u = await service.getUser(at);
        if (u) return { userId: u.userId };
      }
      if (rt) {
        const s = await refresh(rt);
        if (s) return { userId: s.userId, setCookies: setOrgSessionCookies(s, secure) };
      }
      // Một phản hồi tới muộn có thể mang phiên cũ, trong khi trình duyệt đã nhận cookie mới.
      // Chỉ các thao tác đăng xuất và xóa tài khoản chủ động mới xóa cookie.
      return undefined;
    },
  };
}
