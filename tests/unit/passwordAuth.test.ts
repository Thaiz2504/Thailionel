import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthServiceError, type AuthService } from '../../src/server/auth/service.ts';
import { createHandler } from '../../src/server/http/handler.ts';
import type { Ctx } from '../../src/server/ctx.ts';
import type { LogLine } from '../../src/server/http/types.ts';

const origin = 'https://app.test',
  secret = 'fixture-password-123';
const session = {
  userId: '11111111-2222-4333-8444-555555555555',
  accessToken: 'AT',
  refreshToken: 'RT',
  expiresIn: 3600,
};
function fixture(overrides: Partial<AuthService> = {}) {
  const logs: LogLine[] = [],
    calls: { kind: string; email?: string; password?: string; redirect?: string }[] = [];
  let used = false,
    rejectPassword = false;
  const counts = new Map<string, number>();
  const svc: AuthService = {
    sendEmailLink: async () => {},
    verifyEmailCode: async () => null,
    verifyEmailToken: async () => null,
    getUser: async (token) => (token === 'AT' ? { userId: session.userId } : null),
    refresh: async () => null,
    signOut: async () => {},
    deleteUser: async () => {},
    async signInPassword(email, password) {
      calls.push({ kind: 'login', email, password });
      return password === secret ? session : null;
    },
    async signUpPassword(email, password, redirect) {
      calls.push({ kind: 'register', email, password, redirect });
      return null;
    },
    async sendPasswordRecovery(email, redirect) {
      calls.push({ kind: 'recovery', email, redirect });
    },
    async verifyRecoveryToken(token) {
      if (used || token !== 'recovery-proof') return null;
      used = true;
      return session;
    },
    async updatePassword(_token, password) {
      if (rejectPassword) {
        rejectPassword = false;
        throw new AuthServiceError('PASSWORD_REJECTED', 'provider private details');
      }
      calls.push({ kind: 'update', password });
    },
    async resetPasswordWithToken(token, password) {
      if (used || token !== 'neon-reset-proof')
        throw new AuthServiceError('INVALID_CREDENTIALS', 'private provider details');
      used = true;
      calls.push({ kind: 'reset', password });
    },
    ...overrides,
  };
  const handler = createHandler({
    ctx: { pool: {} as Ctx['pool'], now: () => new Date(), inviteSecret: 'fixture' },
    auth: { identify: async () => undefined },
    authService: svc,
    appOrigin: origin,
    secureCookies: true,
    getIp: () => 'fixture-ip',
    log: (line) => logs.push(line),
    limiter: {
      async hit(key, limit) {
        const n = (counts.get(key) ?? 0) + 1;
        counts.set(key, n);
        return { ok: n <= limit, retryAfterSec: 60 };
      },
    },
  });
  const request = (path: string, body: unknown, cookie = '', requestOrigin = origin) =>
    handler(
      new Request(origin + path, {
        method: 'POST',
        headers: { origin: requestOrigin, 'content-type': 'application/json', cookie },
        body: JSON.stringify(body),
      }),
    );
  return {
    request,
    handler,
    calls,
    logs,
    rejectNextPassword: () => {
      rejectPassword = true;
    },
  };
}

test('đăng nhập mật khẩu cấp HttpOnly cookie, không trả token hay mật khẩu và chặn chuyển hướng ra ngoài', async () => {
  const f = fixture();
  const res = await f.request('/api/auth/login', {
    email: ' A@B.VN ',
    password: secret,
    next: '//evil.test',
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { redirectTo: '/trips' });
  assert.equal(res.headers.getSetCookie().length, 2);
  for (const cookie of res.headers.getSetCookie()) assert.match(cookie, /HttpOnly; SameSite=Lax; Secure/);
  assert.equal(f.calls[0]!.email, 'a@b.vn');
  assert.equal(f.logs.at(-1)?.requestId, res.headers.get('x-request-id'));
  assert.equal(f.logs.at(-1)?.status, res.status);
  assert.equal(f.logs.at(-1)?.route, 'POST /api/auth/login');
  assert.ok(!JSON.stringify(f.logs).includes(secret));
  assert.ok(!JSON.stringify(f.logs).includes('a@b.vn'));
});

test('Neon reset: chặn CSRF, không trả token, xóa cookie cũ và chỉ chấp nhận một lần', async () => {
  const f = fixture();
  const body = { token: 'neon-reset-proof', password: secret, next: '//evil.test' };
  assert.equal(
    (await f.request('/api/auth/password-reset-token', body, '', 'https://evil.test')).status,
    403,
  );
  assert.equal(f.calls.length, 0);
  const res = await f.request('/api/auth/password-reset-token', body);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { redirectTo: '/login?next=%2Ftrips' });
  assert.ok(res.headers.getSetCookie().every((c) => c.includes('Max-Age=0') && c.includes('HttpOnly')));
  assert.equal((await f.request('/api/auth/password-reset-token', body)).status, 401);
  assert.ok(!JSON.stringify(f.logs).includes('neon-reset-proof') && !JSON.stringify(f.logs).includes(secret));
});

test('sai mật khẩu không có cookie; giới hạn thử theo email và chặn CSRF trước dịch vụ', async () => {
  const f = fixture();
  const bad = await f.request('/api/auth/login', { email: 'a@b.vn', password: 'wrong' });
  assert.equal(bad.status, 401);
  assert.equal(bad.headers.getSetCookie().length, 0);
  for (let i = 0; i < 7; i++) await f.request('/api/auth/login', { email: 'a@b.vn', password: 'wrong' });
  const rate = await f.request('/api/auth/login', { email: 'a@b.vn', password: secret });
  assert.equal(rate.status, 429);
  const fresh = fixture();
  assert.equal(
    (
      await fresh.request(
        '/api/auth/register',
        { email: 'a@b.vn', password: secret },
        '',
        'https://evil.test',
      )
    ).status,
    403,
  );
  assert.equal(fresh.calls.length, 0);
});

test('đăng ký kiểm tra mật khẩu, giữ next an toàn và phản hồi xác nhận chung', async () => {
  const f = fixture();
  assert.equal((await f.request('/api/auth/register', { email: 'a@b.vn', password: 'short' })).status, 400);
  assert.equal(f.calls.length, 0);
  const res = await f.request('/api/auth/register', {
    email: 'a@b.vn',
    password: secret,
    next: '/trips?idea=coast-weekend#create-trip',
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { sent: true });
  assert.equal(res.headers.getSetCookie().length, 0);
  assert.equal(
    new URL(f.calls[0]!.redirect!).searchParams.get('next'),
    '/trips?idea=coast-weekend#create-trip',
  );
});

test('yêu cầu quên mật khẩu không tiết lộ tài khoản tồn tại và bị giới hạn gửi', async () => {
  const f = fixture();
  for (let i = 0; i < 5; i++) {
    const res = await f.request('/api/auth/password-recovery', {
      email: 'missing@b.vn',
      next: '//evil.test',
    });
    assert.deepEqual(await res.json(), { sent: true });
  }
  assert.equal((await f.request('/api/auth/password-recovery', { email: 'missing@b.vn' })).status, 429);
  assert.equal(new URL(f.calls[0]!.redirect!).searchParams.get('next'), '/trips');
});

test('xem trước link recovery không tiêu thụ token, xác nhận POST chỉ thành công một lần', async () => {
  const f = fixture();
  for (let i = 0; i < 2; i++) {
    const res = await f.handler(
      new Request(origin + '/auth/callback?type=recovery&token_hash=recovery-proof&next=%2Ftrips'),
    );
    assert.equal(res.status, 302);
    assert.equal(res.headers.getSetCookie().length, 0);
    const dest = new URL(res.headers.get('location')!);
    assert.equal(dest.searchParams.get('mode'), 'reset');
    assert.equal(new URLSearchParams(dest.hash.slice(1)).get('token_hash'), 'recovery-proof');
  }
  const verified = await f.request('/api/auth/recovery-verify', { tokenHash: 'recovery-proof' });
  assert.equal(verified.status, 200);
  assert.equal(verified.headers.getSetCookie().length, 2);
  assert.equal((await f.request('/api/auth/recovery-verify', { tokenHash: 'recovery-proof' })).status, 400);
});

test('đổi mật khẩu cần access cookie hợp lệ; thất bại không lộ dữ liệu và có thể thử lại', async () => {
  const f = fixture();
  assert.equal((await f.request('/api/auth/password-update', { password: secret })).status, 401);
  assert.equal(
    (await f.request('/api/auth/password-update', { password: secret }, 'ck_at=invalid')).status,
    401,
  );
  assert.equal((await f.request('/api/auth/password-update', { password: 'short' }, 'ck_at=AT')).status, 400);
  f.rejectNextPassword();
  const rejected = await f.request('/api/auth/password-update', { password: secret }, 'ck_at=AT');
  assert.equal(rejected.status, 400);
  assert.ok(!(await rejected.text()).includes('private details'));
  const res = await f.request('/api/auth/password-update', { password: secret, next: '/trips' }, 'ck_at=AT');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { redirectTo: '/trips' });
  assert.ok(!JSON.stringify(f.logs).includes(secret));
});

test('OTP recovery: gửi có cooldown; kiểm tra mã/mật khẩu, chặn CSRF, xóa cookie và không ghi bí mật vào log', async () => {
  let sends = 0,
    resets = 0;
  const f = fixture({
    sendPasswordRecoveryCode: async () => {
      sends++;
    },
    resetPasswordWithCode: async (_email, code) => {
      if (code !== '012345') throw new AuthServiceError('INVALID_CREDENTIALS', 'PRIVATE');
      resets++;
    },
  });
  const request = { email: ' A@B.VN ', code: '012345', password: secret };
  assert.equal(
    (await f.request('/api/auth/password-reset-code', request, '', 'https://evil.test')).status,
    403,
  );
  assert.equal(resets, 0);
  const sent = await f.request('/api/auth/password-recovery', { email: 'a@b.vn' });
  assert.deepEqual(await sent.json(), { sent: true, method: 'code' });
  assert.equal(sent.headers.getSetCookie().length, 0);
  assert.equal((await f.request('/api/auth/password-recovery', { email: 'a@b.vn' })).status, 429);
  assert.equal(sends, 1);
  assert.equal(
    (await f.request('/api/auth/password-reset-code', { ...request, password: 'short' })).status,
    400,
  );
  assert.equal(
    (await f.request('/api/auth/password-reset-code', { ...request, code: '12345X' })).status,
    400,
  );
  const wrong = await f.request('/api/auth/password-reset-code', { ...request, code: '999999' });
  assert.equal(wrong.status, 400);
  assert.equal((await wrong.json()).error.code, 'ERR_RECOVERY_INVALID');
  assert.equal(wrong.headers.getSetCookie().length, 0);
  const reset = await f.request('/api/auth/password-reset-code', request);
  assert.deepEqual(await reset.json(), { done: true });
  assert.equal(resets, 1);
  assert.ok(
    reset.headers.getSetCookie().length === 2 &&
      reset.headers.getSetCookie().every((c) => c.includes('Max-Age=0') && c.includes('HttpOnly')),
  );
  assert.ok(!JSON.stringify(f.logs).includes(secret) && !JSON.stringify(f.logs).includes('012345'));
});

test('OTP recovery: giới hạn đoán mã và không lộ lỗi SMTP hoặc bật luồng khi thiếu cấu hình', async () => {
  const f = fixture({
    resetPasswordWithCode: async () => {
      throw new AuthServiceError('INVALID_CREDENTIALS', 'PRIVATE');
    },
  });
  for (let i = 0; i < 8; i++)
    assert.equal(
      (
        await f.request('/api/auth/password-reset-code', {
          email: 'a@b.vn',
          code: '000000',
          password: secret,
        })
      ).status,
      400,
    );
  assert.equal(
    (await f.request('/api/auth/password-reset-code', { email: 'a@b.vn', code: '000000', password: secret }))
      .status,
    429,
  );
  const unavailable = fixture({
    sendPasswordRecoveryCode: async () => {
      throw new Error('SMTP SECRET');
    },
  });
  const failure = await unavailable.request('/api/auth/password-recovery', { email: 'a@b.vn' });
  assert.equal(failure.status, 502);
  assert.ok(!(await failure.text()).includes('SMTP SECRET'));
  const disabled = fixture({
    capabilities: { emailVerification: false, emailLogin: false, passwordRecovery: false },
  });
  assert.equal((await disabled.request('/api/auth/password-recovery', { email: 'a@b.vn' })).status, 502);
});
