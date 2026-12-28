import test from 'node:test';
import assert from 'node:assert/strict';
import type { AuthService } from '../../src/server/auth/service.ts';
import type { Ctx } from '../../src/server/ctx.ts';
import { createHandler } from '../../src/server/http/handler.ts';
import { LIMITS } from '../../src/server/http/rateLimit.ts';
import type { LogLine } from '../../src/server/http/types.ts';

const origin = 'https://app.test';
const session = {
  userId: 'test-user',
  accessToken: 'fixture-access',
  refreshToken: 'fixture-refresh',
  expiresIn: 3600,
};

function fixture() {
  let used = false;
  const attempts: { email?: string; proof: string }[] = [];
  const logs: LogLine[] = [];
  const counts = new Map<string, number>();
  const authService: AuthService = {
    sendEmailLink: async () => {},
    async verifyEmailToken(proof) {
      attempts.push({ proof });
      if (used || proof !== 'fixture-link') return null;
      used = true;
      return session;
    },
    async verifyEmailCode(email, proof) {
      attempts.push({ email, proof });
      return proof === '012345' ? session : null;
    },
    getUser: async () => null,
    refresh: async () => null,
    signOut: async () => {},
    deleteUser: async () => {},
  };
  const handler = createHandler({
    ctx: { pool: {} as Ctx['pool'], now: () => new Date(), inviteSecret: 'fixture' },
    auth: { identify: async () => undefined },
    authService,
    appOrigin: origin,
    secureCookies: true,
    getIp: (req) => req.headers.get('x-test-ip') ?? 'fixture-ip',
    log: (entry) => logs.push(entry),
    limiter: {
      async hit(key, limit) {
        const n = (counts.get(key) ?? 0) + 1;
        counts.set(key, n);
        return { ok: n <= limit, retryAfterSec: 40 };
      },
    },
  });
  const verify = (body: unknown, requestOrigin = origin, ip = 'fixture-ip') =>
    handler(
      new Request(origin + '/api/auth/email-verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: requestOrigin, 'x-test-ip': ip },
        body: JSON.stringify(body),
      }),
    );
  return { handler, verify, attempts, logs };
}

test('xem trước email không dùng token; xác nhận cấp cookie đúng một lần', async () => {
  const { handler, verify, attempts, logs } = fixture();
  const request = new Request(origin + '/auth/callback?type=email&token_hash=fixture-link&next=%2Ftrips');
  for (let i = 0; i < 2; i++) {
    const open = await handler(request);
    const dest = new URL(open.headers.get('location')!);
    assert.equal(open.status, 302);
    assert.equal(open.headers.get('referrer-policy'), 'no-referrer');
    assert.deepEqual(open.headers.getSetCookie(), []);
    assert.equal(dest.origin + dest.pathname, origin + '/login');
    assert.equal(dest.searchParams.get('confirm'), 'email');
    assert.equal(dest.searchParams.get('token_hash'), null);
    assert.equal(new URLSearchParams(dest.hash.slice(1)).get('token_hash'), 'fixture-link');
  }
  assert.deepEqual(attempts, []);
  const confirmed = await verify({ tokenHash: 'fixture-link', next: '/trips' });
  assert.equal(confirmed.status, 200);
  assert.deepEqual(await confirmed.json(), { redirectTo: '/trips' });
  assert.equal(confirmed.headers.getSetCookie().length, 2);
  assert.ok(
    confirmed.headers
      .getSetCookie()
      .every((cookie) => cookie.includes('HttpOnly') && cookie.includes('Secure')),
  );
  const repeated = await verify({ tokenHash: 'fixture-link' });
  assert.equal(repeated.status, 400);
  assert.deepEqual(repeated.headers.getSetCookie(), []);
  assert.ok(!JSON.stringify(logs).includes('fixture-link'));
});

test('mã email kiểm tra Origin và đầu vào, chuẩn hóa email và giới hạn số lần thử theo địa chỉ', async () => {
  const { verify, attempts, logs } = fixture();
  assert.equal((await verify({ email: 'a@b.vn', code: '012345' }, 'https://wrong.test')).status, 403);
  assert.equal((await verify({ email: 'a@b.vn', code: '0123ax' })).status, 400);
  assert.deepEqual(attempts, []);
  const response = await verify({ email: ' A@B.VN ', code: '012345', next: '//wrong.test/' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { redirectTo: '/' });
  assert.deepEqual(attempts[0], { email: 'a@b.vn', proof: '012345' });
  assert.equal(response.headers.getSetCookie().length, 2);
  for (let i = 1; i < LIMITS.emailVerifyAddress.limit; i++) {
    assert.equal(
      (await verify({ email: 'a@b.vn', code: '111111' }, 'https://app.test', 'ip-' + i)).status,
      400,
    );
  }
  const throttled = await verify({ email: 'a@b.vn', code: '012345' }, origin, 'another-ip');
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get('retry-after'), '40');
  assert.equal(attempts.length, LIMITS.emailVerifyAddress.limit);
  const log = JSON.stringify(logs);
  assert.ok(!log.includes('a@b.vn') && !log.includes('012345'));
});
