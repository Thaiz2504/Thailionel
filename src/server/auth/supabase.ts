import { AuthServiceError, type AuthService, type VerifiedSession } from './service.ts';

export type SupabaseConfig = {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Cài đặt bằng REST của Supabase Auth (GoTrue). Lỗi không bao giờ mang theo khóa, token hay email.
export function supabaseAuthService(cfg: SupabaseConfig): AuthService {
  const base = cfg.url.replace(/\/+$/, '') + '/auth/v1';
  const f = cfg.fetch ?? fetch;
  const call = async (
    path: string,
    init: { method: string; key: string; bearer?: string; body?: unknown },
  ): Promise<Response> => {
    const isNewKey = init.key.startsWith('sb_publishable_') || init.key.startsWith('sb_secret_');
    const bearer = init.bearer ?? (isNewKey ? undefined : init.key);
    try {
      return await f(base + path, {
        method: init.method,
        headers: {
          apikey: init.key,
          ...(bearer ? { authorization: 'Bearer ' + bearer } : {}),
          ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(cfg.timeoutMs ?? 8000),
      });
    } catch {
      throw new AuthServiceError('FAILED', 'Không gọi được dịch vụ xác thực.');
    }
  };
  const asSession = async (res: Response): Promise<VerifiedSession> => {
    const j = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      refresh_token?: unknown;
      expires_in?: unknown;
      user?: { id?: unknown };
    } | null;
    if (
      !j ||
      typeof j.access_token !== 'string' ||
      typeof j.refresh_token !== 'string' ||
      typeof j.expires_in !== 'number' ||
      typeof j.user?.id !== 'string' ||
      !UUID.test(j.user.id)
    )
      throw new AuthServiceError('FAILED', 'Phản hồi xác thực không đúng dạng.');
    return {
      accessToken: j.access_token,
      refreshToken: j.refresh_token,
      expiresIn: Math.max(60, Math.floor(j.expires_in)),
      userId: j.user.id,
    };
  };
  const invalid = (s: number) => s === 400 || s === 401 || s === 403 || s === 404 || s === 422; // liên kết hoặc token không dùng được: không phải lỗi hệ thống
  async function verify(
    proof: { token_hash: string } | { email: string; token: string },
    type = 'email',
  ): Promise<VerifiedSession | null> {
    const res = await call('/verify', { method: 'POST', key: cfg.anonKey, body: { type, ...proof } });
    if (res.ok) return asSession(res);
    if (invalid(res.status)) return null;
    throw new AuthServiceError(res.status === 429 ? 'RATE_LIMIT' : 'FAILED', 'Không xác minh được email.');
  }

  return {
    async signInPassword(email, password) {
      const res = await call('/token?grant_type=password', {
        method: 'POST',
        key: cfg.anonKey,
        body: { email, password },
      });
      if (res.ok) return asSession(res);
      if (invalid(res.status)) return null;
      throw new AuthServiceError(res.status === 429 ? 'RATE_LIMIT' : 'FAILED', 'Không đăng nhập được.');
    },
    async signUpPassword(email, password, redirectTo) {
      const res = await call('/signup?redirect_to=' + encodeURIComponent(redirectTo), {
        method: 'POST',
        key: cfg.anonKey,
        body: { email, password },
      });
      if (res.ok) {
        const result = await res
          .clone()
          .json()
          .catch(() => null);
        if (result?.access_token) return asSession(res);
        if (UUID.test(result?.id ?? '') || UUID.test(result?.user?.id ?? '')) return null;
        throw new AuthServiceError('FAILED', 'Phản hồi đăng ký không đúng dạng.');
      }
      const result = await res.json().catch(() => null);
      if (['user_already_exists', 'email_exists'].includes(result?.code)) return null;
      if (result?.code === 'weak_password')
        throw new AuthServiceError('PASSWORD_REJECTED', 'Mật khẩu chưa được chấp nhận.');
      throw new AuthServiceError(res.status === 429 ? 'RATE_LIMIT' : 'FAILED', 'Không đăng ký được.');
    },
    async sendPasswordRecovery(email, redirectTo) {
      const res = await call('/recover?redirect_to=' + encodeURIComponent(redirectTo), {
        method: 'POST',
        key: cfg.anonKey,
        body: { email },
      });
      if (res.ok) return;
      const result = await res.json().catch(() => null);
      if (result?.code === 'user_not_found') return;
      throw new AuthServiceError(
        res.status === 429 ? 'RATE_LIMIT' : 'FAILED',
        'Không gửi được email khôi phục.',
      );
    },
    verifyRecoveryToken: (tokenHash) => verify({ token_hash: tokenHash }, 'recovery'),
    async updatePassword(accessToken, password) {
      const res = await call('/user', {
        method: 'PUT',
        key: cfg.anonKey,
        bearer: accessToken,
        body: { password },
      });
      if (res.ok) return;
      if (res.status === 401 || res.status === 403)
        throw new AuthServiceError('INVALID_CREDENTIALS', 'Phiên xác thực không còn hiệu lực.');
      const result = await res.json().catch(() => null);
      if (
        ['weak_password', 'same_password', 'reauthentication_needed', 'reauthentication_not_valid'].includes(
          result?.code,
        )
      )
        throw new AuthServiceError('PASSWORD_REJECTED', 'Chưa đổi được mật khẩu.');
      throw new AuthServiceError(res.status === 429 ? 'RATE_LIMIT' : 'FAILED', 'Không đổi được mật khẩu.');
    },
    async sendEmailLink(email, redirectTo) {
      const res = await call('/otp?redirect_to=' + encodeURIComponent(redirectTo), {
        method: 'POST',
        key: cfg.anonKey,
        body: { email, create_user: true },
      });
      if (res.ok) return;
      throw new AuthServiceError(res.status === 429 ? 'RATE_LIMIT' : 'FAILED', 'Không gửi được liên kết.');
    },
    verifyEmailToken: (tokenHash) => verify({ token_hash: tokenHash }),
    verifyEmailCode: (email, code) => verify({ email, token: code }),
    async getUser(accessToken) {
      const res = await call('/user', { method: 'GET', key: cfg.anonKey, bearer: accessToken });
      if (res.ok) {
        const j = (await res.json().catch(() => null)) as { id?: unknown } | null;
        if (!j || typeof j.id !== 'string' || !UUID.test(j.id))
          throw new AuthServiceError('FAILED', 'Phản hồi xác thực không đúng dạng.');
        return { userId: j.id };
      }
      if (invalid(res.status)) return null;
      throw new AuthServiceError('FAILED', 'Không kiểm tra được phiên.');
    },
    async refresh(refreshToken) {
      const res = await call('/token?grant_type=refresh_token', {
        method: 'POST',
        key: cfg.anonKey,
        body: { refresh_token: refreshToken },
      });
      if (res.ok) return asSession(res);
      if (invalid(res.status)) return null;
      throw new AuthServiceError('FAILED', 'Không làm mới được phiên.');
    },
    async signOut(accessToken) {
      try {
        await call('/logout?scope=local', { method: 'POST', key: cfg.anonKey, bearer: accessToken });
      } catch {
        /* cố gắng hết sức */
      }
    },
    async deleteUser(userId) {
      if (!UUID.test(userId)) throw new AuthServiceError('FAILED', 'Mã người dùng không hợp lệ.');
      const res = await call('/admin/users/' + userId, { method: 'DELETE', key: cfg.serviceRoleKey });
      if (res.ok || res.status === 404) return; // đã xóa rồi: gọi lại an toàn
      throw new AuthServiceError('FAILED', 'Không xóa được người dùng.');
    },
  };
}
