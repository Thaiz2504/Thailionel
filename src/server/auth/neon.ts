import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Pool } from 'pg';
import { betterAuth } from 'better-auth';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { bearer, emailOTP, magicLink } from 'better-auth/plugins';
import bcrypt from 'bcryptjs';
import { AuthServiceError, type AuthService, type VerifiedSession } from './service.ts';
import { safeNextPath } from './safeNext.ts';

export type AuthMail = { to: string; subject: string; text: string };
export type NeonAuthConfig = {
  pool: Pool;
  origin: string;
  secret: string;
  sendMail: (mail: AuthMail) => Promise<void>;
  requireEmailVerification?: boolean;
  emailEnabled?: boolean;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// New passwords use scrypt; imported Supabase bcrypt hashes keep working without rehashing passwords in plaintext.
export const migratedPassword = {
  hash: hashPassword,
  verify: async ({ hash, password }: { hash: string; password: string }) =>
    /^\$2[aby]\$/.test(hash) ? bcrypt.compare(password, hash) : verifyPassword({ hash, password }),
};

export function createNeonAuth(cfg: NeonAuthConfig) {
  if (cfg.secret.length < 32) throw new Error('BETTER_AUTH_SECRET cần ít nhất 32 ký tự ngẫu nhiên.');
  if (cfg.requireEmailVerification !== false && cfg.emailEnabled === false)
    throw new Error('Cần cấu hình gửi email trước khi bật xác nhận tài khoản.');
  return betterAuth({
    appName: 'Chốt Kèo',
    baseURL: cfg.origin,
    basePath: '/api/neon-auth',
    secret: cfg.secret,
    database: cfg.pool,
    trustedOrigins: [cfg.origin],
    logger: { disabled: true },
    user: {
      modelName: 'ck_auth_user',
      additionalFields: { legacyMetadata: { type: 'json', required: false, input: false } },
    },
    session: { modelName: 'ck_auth_session', expiresIn: 7 * 86400, updateAge: 86400 },
    account: { modelName: 'ck_auth_account' },
    verification: { modelName: 'ck_auth_verification' },
    advanced: { database: { generateId: () => randomUUID() } },
    // Only invoked behind our existing API's persistent PostgreSQL rate limiter; no public Better Auth handler.
    rateLimit: { enabled: false },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: cfg.requireEmailVerification !== false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      password: migratedPassword,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token, url: providerURL }) => {
        const url = new URL('/login', cfg.origin);
        url.searchParams.set('mode', 'reset');
        url.searchParams.set('token', token);
        const callback = new URL(
          new URL(providerURL).searchParams.get('callbackURL') ?? '/login',
          cfg.origin,
        );
        url.searchParams.set('next', safeNextPath(callback.searchParams.get('next') ?? undefined, '/trips'));
        await cfg.sendMail({
          to: user.email,
          subject: 'Đặt lại mật khẩu Chốt Kèo',
          text: `Mở liên kết để đặt mật khẩu mới: ${url}\nNếu không yêu cầu, bạn có thể bỏ qua thư này.`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: cfg.requireEmailVerification !== false,
      sendOnSignIn: cfg.requireEmailVerification !== false,
      autoSignInAfterVerification: true,
    },
    plugins: [
      bearer({ requireSignature: true }),
      emailOTP({
        overrideDefaultEmailVerification: true,
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        sendVerificationOTP: async ({ email, otp, type }) =>
          cfg.sendMail({
            to: email,
            subject: type === 'forget-password' ? 'Mã đặt lại mật khẩu Chốt Kèo' : 'Mã xác nhận Chốt Kèo',
            text: `${type === 'forget-password' ? 'Mã đặt lại mật khẩu' : 'Mã xác nhận'} của bạn: ${otp}\nMã có hiệu lực 10 phút và chỉ dùng một lần. Không chia sẻ mã này.\nNếu không yêu cầu, bạn có thể bỏ qua thư này.`,
          }),
      }),
      magicLink({
        expiresIn: 600,
        storeToken: 'hashed',
        sendMagicLink: async ({ email, token, url: providerURL }) => {
          const url = new URL('/auth/callback', cfg.origin);
          url.searchParams.set('token_hash', token);
          const callback = new URL(
            new URL(providerURL).searchParams.get('callbackURL') ?? '/trips',
            cfg.origin,
          );
          url.searchParams.set(
            'next',
            callback.origin === cfg.origin
              ? safeNextPath(callback.pathname + callback.search, '/trips')
              : '/trips',
          );
          await cfg.sendMail({
            to: email,
            subject: 'Liên kết đăng nhập Chốt Kèo',
            text: `Mở liên kết để đăng nhập: ${url}\nLiên kết có hiệu lực 10 phút và chỉ dùng một lần.`,
          });
        },
      }),
    ],
  });
}

export function neonAuthService(cfg: NeonAuthConfig): AuthService {
  const outbox = new AsyncLocalStorage<AuthMail[]>();
  const auth = createNeonAuth({
    ...cfg,
    sendMail: async (mail) => {
      const pending = outbox.getStore();
      if (pending) pending.push(mail);
      else await cfg.sendMail(mail);
    },
  });
  // Invoke the library server-side. Tokens stay in the existing HttpOnly cookies, never localStorage.
  const call = async (path: string, body?: unknown, token?: string, agent?: string) => {
    try {
      return await auth.handler(
        new Request(cfg.origin + '/api/neon-auth' + path, {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            origin: cfg.origin,
            ...(agent ? { 'user-agent': agent.slice(0, 300) } : {}),
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...(token ? { authorization: 'Bearer ' + token } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        }),
      );
    } catch {
      throw new AuthServiceError('FAILED', 'Dịch vụ xác thực chưa sẵn sàng.');
    }
  };
  const json = (r: Response): Promise<any> => r.json().catch(() => null);
  const check = async (r: Response) => {
    if (r.ok) return;
    const data = await json(r);
    throw new AuthServiceError(
      r.status === 429 ? 'RATE_LIMIT' : /PASSWORD/.test(data?.code ?? '') ? 'PASSWORD_REJECTED' : 'FAILED',
      'Không thực hiện được yêu cầu xác thực.',
    );
  };
  const sessionFrom = async (r: Response): Promise<VerifiedSession | null> => {
    if (r.status >= 400) {
      if ([400, 401, 403, 404, 422].includes(r.status)) return null;
      await check(r);
    }
    const token = r.headers.get('set-auth-token');
    if (!token) return null;
    const s = await json(await call('/get-session', undefined, token));
    if (!UUID.test(s?.user?.id ?? '') || !s?.session?.expiresAt)
      throw new AuthServiceError('FAILED', 'Phản hồi phiên không hợp lệ.');
    return {
      userId: s.user.id,
      accessToken: token,
      refreshToken: token,
      expiresIn: Math.max(1, Math.floor((Date.parse(s.session.expiresAt) - Date.now()) / 1000)),
    };
  };
  return {
    capabilities: {
      emailVerification: cfg.requireEmailVerification !== false,
      emailLogin: cfg.emailEnabled !== false,
      passwordRecovery: cfg.emailEnabled !== false,
    },
    signInPassword: async (email, password, agent) =>
      sessionFrom(await call('/sign-in/email', { email, password }, undefined, agent)),
    async signUpPassword(email, password, _redirect, agent) {
      const r = await call(
        '/sign-up/email',
        { email, password, name: email.split('@')[0] },
        undefined,
        agent,
      );
      if (r.status === 422 || r.status === 409) {
        const error = await json(r.clone());
        if (/USER_ALREADY_EXISTS/.test(error?.code ?? '')) {
          if (cfg.requireEmailVerification === false)
            throw new AuthServiceError('ACCOUNT_EXISTS', 'Không tạo được tài khoản với email này.');
          return null;
        }
      }
      await check(r);
      return sessionFrom(r);
    },
    async sendEmailLink(email, redirectTo) {
      if (cfg.emailEnabled === false) throw new AuthServiceError('FAILED', 'Đăng nhập email chưa được bật.');
      // One email containing both choices; collection is isolated per request, never shared across users.
      const messages: AuthMail[] = [];
      const next = safeNextPath(new URL(redirectTo).searchParams.get('next') ?? undefined, '/trips');
      await outbox.run(messages, async () => {
        await check(await call('/sign-in/magic-link', { email, callbackURL: cfg.origin + next }));
        await check(await call('/email-otp/send-verification-otp', { email, type: 'sign-in' }));
      });
      if (!messages.length || messages.some((m) => m.to !== email))
        throw new AuthServiceError('FAILED', 'Không chuẩn bị được email.');
      await cfg.sendMail({
        to: email,
        subject: 'Đăng nhập Chốt Kèo',
        text: messages.map((m) => m.text).join('\n\nHoặc dùng mã bên dưới:\n'),
      });
    },
    async verifyEmailToken(token) {
      return sessionFrom(
        await call(
          '/magic-link/verify?token=' +
            encodeURIComponent(token) +
            '&callbackURL=' +
            encodeURIComponent(cfg.origin + '/trips'),
        ),
      );
    },
    async verifyEmailCode(email, code) {
      const verification = await call('/email-otp/verify-email', { email, otp: code });
      if (verification.ok) return sessionFrom(verification);
      if (verification.status === 429 || verification.status >= 500) {
        await check(verification);
        return null;
      }
      return sessionFrom(await call('/sign-in/email-otp', { email, otp: code }));
    },
    async sendPasswordRecovery(email, redirectTo) {
      if (cfg.emailEnabled === false)
        throw new AuthServiceError('FAILED', 'Khôi phục qua email chưa được bật.');
      const next = safeNextPath(new URL(redirectTo).searchParams.get('next') ?? undefined, '/trips');
      await check(
        await call('/request-password-reset', {
          email,
          redirectTo: cfg.origin + '/login?mode=reset&next=' + encodeURIComponent(next),
        }),
      );
    },
    async sendPasswordRecoveryCode(email) {
      if (cfg.emailEnabled === false)
        throw new AuthServiceError('FAILED', 'Khôi phục qua email chưa được bật.');
      await check(await call('/email-otp/request-password-reset', { email }));
    },
    async resetPasswordWithCode(email, code, password) {
      if (cfg.emailEnabled === false)
        throw new AuthServiceError('FAILED', 'Khôi phục qua email chưa được bật.');
      const r = await call('/email-otp/reset-password', { email, otp: code, password });
      if (!r.ok && r.status < 500 && r.status !== 429) {
        const data = await json(r);
        if (/PASSWORD/.test(data?.code ?? ''))
          throw new AuthServiceError('PASSWORD_REJECTED', 'Mật khẩu chưa được chấp nhận.');
        throw new AuthServiceError('INVALID_CREDENTIALS', 'Mã xác nhận không hợp lệ.');
      }
      await check(r);
    },
    async resetPasswordWithToken(token, password) {
      await check(await call('/reset-password', { token, newPassword: password }));
    },
    async accountSession(token) {
      const r = await call('/get-session', undefined, token);
      await check(r);
      const session = (await json(r))?.session;
      return session?.id && session.userId ? { id: session.id, userId: session.userId } : null;
    },
    async changePassword(token, currentPassword, newPassword) {
      const response = await call(
        '/change-password',
        { currentPassword, newPassword, revokeOtherSessions: true },
        token,
      );
      if (response.status === 400) throw new AuthServiceError('PASSWORD_REJECTED', 'Không thể đổi mật khẩu.');
      await check(response);
    },
    async sendVerification(email) {
      if (cfg.emailEnabled === false) throw new AuthServiceError('FAILED', 'Chưa cấu hình email.');
      await check(await call('/email-otp/send-verification-otp', { email, type: 'email-verification' }));
    },
    async getUser(token) {
      const r = await call('/get-session', undefined, token);
      await check(r);
      const s = await json(r);
      return UUID.test(s?.user?.id ?? '') ? { userId: s.user.id } : null;
    },
    async refresh(token) {
      const r = await call('/get-session', undefined, token);
      await check(r);
      const s = await json(r);
      if (!UUID.test(s?.user?.id ?? '')) return null;
      return {
        userId: s.user.id,
        accessToken: r.headers.get('set-auth-token') ?? token,
        refreshToken: r.headers.get('set-auth-token') ?? token,
        expiresIn: Math.max(1, Math.floor((Date.parse(s.session.expiresAt) - Date.now()) / 1000)),
      };
    },
    async signOut(token) {
      try {
        await call('/sign-out', {}, token);
      } catch {
        /* Local cookies are always removed by the route. */
      }
    },
    async deleteUser(userId) {
      if (!UUID.test(userId)) throw new AuthServiceError('FAILED', 'Mã người dùng không hợp lệ.');
      // Existing UC-17 authorizes this call; library tables cascade sessions and accounts.
      await cfg.pool.query('delete from ck_auth_user where id = $1', [userId]);
    },
  };
}
