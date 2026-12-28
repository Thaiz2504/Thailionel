import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ctx as baseCtx, pool, uuid } from './helpers.ts';
import { createHandler } from '../../src/server/http/handler.ts';
import { pgRateLimiter } from '../../src/server/http/rateLimit.ts';
import { sessionAuthProvider } from '../../src/server/http/sessionAuth.ts';
import { AuthServiceError, type AuthService, type VerifiedSession } from '../../src/server/auth/service.ts';
import type { LogLine } from '../../src/server/http/types.ts';

after(() => pool.end());

const ORIGIN = 'https://app.test';

// Dịch vụ xác thực giả trong bộ nhớ: liên kết dùng một lần, refresh token xoay vòng, access token có thể "hết hạn".
function fakeAuth() {
  const users = new Map<string, string>(); // email → userId
  const links = new Map<string, string>(); // tokenHash → email
  const access = new Map<string, string>(); // accessToken → userId
  const refresh = new Map<string, string>(); // refreshToken còn hiệu lực → userId
  const sent: { email: string; redirectTo: string; tokenHash: string }[] = [];
  const deleted: string[] = [];
  const signedOut: string[] = [];
  const st = { failSend: false, rateLimitSend: false, failVerify: false, failDelete: false };
  const mint = (userId: string): VerifiedSession => {
    const s = {
      accessToken: 'at_' + randomUUID(),
      refreshToken: 'rt_' + randomUUID(),
      expiresIn: 3600,
      userId,
    };
    access.set(s.accessToken, userId);
    refresh.set(s.refreshToken, userId);
    return s;
  };
  const svc: AuthService = {
    async sendEmailLink(email, redirectTo) {
      if (st.rateLimitSend) throw new AuthServiceError('RATE_LIMIT', 'x');
      if (st.failSend) throw new AuthServiceError('FAILED', 'x');
      if (!users.has(email)) users.set(email, uuid());
      const tokenHash = 'th_' + randomUUID();
      links.set(tokenHash, email);
      sent.push({ email, redirectTo, tokenHash });
    },
    async verifyEmailToken(h) {
      if (st.failVerify) throw new AuthServiceError('FAILED', 'x');
      const email = links.get(h);
      if (!email) return null;
      links.delete(h);
      return mint(users.get(email)!);
    },
    async verifyEmailCode(email, code) {
      const h = [...links].find(([, address]) => address === email)?.[0];
      return h && code === '012345' ? this.verifyEmailToken(h) : null;
    },
    async getUser(at) {
      const u = access.get(at);
      return u ? { userId: u } : null;
    },
    async refresh(rt) {
      const u = refresh.get(rt);
      if (!u) return null;
      refresh.delete(rt);
      return mint(u);
    },
    async signOut(at) {
      signedOut.push(at);
      access.delete(at);
    },
    async deleteUser(id) {
      if (st.failDelete) throw new AuthServiceError('FAILED', 'x');
      deleted.push(id);
    },
  };
  return { svc, users, links, access, refresh, sent, deleted, signedOut, st };
}

const logs: LogLine[] = [];
const fake = fakeAuth();
const handler = createHandler({
  ctx: { ...baseCtx, authAdmin: fake.svc },
  appOrigin: ORIGIN,
  secureCookies: true,
  log: (l) => logs.push(l),
  auth: sessionAuthProvider(fake.svc, true),
  authService: fake.svc,
  limiter: pgRateLimiter(pool, baseCtx.now),
  getIp: (req) => req.headers.get('x-test-ip') ?? 'unknown',
});

type Opts = { cookie?: string; body?: unknown; origin?: string | null; ip?: string; key?: string };
async function call(method: string, path: string, o: Opts = {}) {
  const h = new Headers();
  if (method !== 'GET' && o.origin !== null) h.set('origin', o.origin ?? ORIGIN);
  h.set('x-test-ip', o.ip ?? randomUUID());
  if (o.cookie) h.set('cookie', o.cookie);
  if (o.key) h.set('idempotency-key', o.key);
  let body: string | undefined;
  if (o.body !== undefined) {
    body = JSON.stringify(o.body);
    h.set('content-type', 'application/json');
  }
  const res = await handler(new Request('http://localhost' + path, { method, headers: h, body }));
  const text = await res.text();
  let json: any;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    /* không phải JSON */
  }
  return {
    res,
    status: res.status,
    text,
    json,
    setCookies: res.headers.getSetCookie(),
    location: res.headers.get('location'),
  };
}
const cookieVal = (sc: string[], name: string): string | undefined =>
  sc
    .find((c) => c.startsWith(name + '='))
    ?.split(';')[0]!
    .split('=')[1];
const jar = (sc: string[]): string => ['ck_at', 'ck_rt'].map((n) => `${n}=${cookieVal(sc, n)}`).join('; ');
const trip = { name: 'Đà Lạt', displayName: 'An', windowStart: '2026-12-10', windowEnd: '2026-12-14' };
const tokenHashFrom = (redirectTo: string, tokenHash: string, type = 'email'): string =>
  `/auth/callback?next=${new URL(redirectTo).searchParams.get('next')}&token_hash=${tokenHash}&type=${type}`;

async function confirmLink(location: string | null) {
  const page = new URL(location!);
  assert.equal(page.origin + page.pathname, ORIGIN + '/login');
  assert.equal(page.searchParams.get('confirm'), 'email');
  const tokenHash = new URLSearchParams(page.hash.slice(1)).get('token_hash');
  return call('POST', '/api/auth/email-verify', { body: { tokenHash, next: page.searchParams.get('next') } });
}

async function login(email: string, next?: string) {
  const before = fake.sent.length;
  const r = await call('POST', '/api/auth/email-link', { body: { email, next } });
  assert.equal(r.status, 200, r.text);
  const m = fake.sent[before]!;
  const link = await call('GET', tokenHashFrom(m.redirectTo, m.tokenHash));
  assert.equal(link.status, 302);
  assert.deepEqual(link.setCookies, []);
  const cb = await confirmLink(link.location);
  return { m, cb };
}

test('UC-01 luồng chính: gửi liên kết → mở liên kết → xác nhận → tạo kèo bằng cookie phiên', async () => {
  const { m, cb } = await login('an@example.com', '/trips/new');
  assert.equal(m.redirectTo.startsWith(ORIGIN + '/auth/callback?next='), true);
  assert.equal(cb.status, 200);
  assert.deepEqual(cb.json, { redirectTo: '/trips/new' });
  const at = cb.setCookies.find((c) => c.startsWith('ck_at='))!,
    rt = cb.setCookies.find((c) => c.startsWith('ck_rt='))!;
  for (const c of [at, rt])
    for (const f of ['HttpOnly', 'SameSite=Lax', 'Secure', 'Path=/'])
      assert.ok(c.includes(f), `${c} thiếu ${f}`);
  assert.ok(at.includes('Max-Age=3600'));
  assert.ok(rt.includes('Max-Age=2592000'));
  assert.equal(cb.res.headers.get('cache-control'), 'no-store');
  assert.equal(cb.res.headers.get('referrer-policy'), 'no-referrer');
  const created = await call('POST', '/api/trips', { cookie: jar(cb.setCookies), key: uuid(), body: trip });
  assert.equal(created.status, 201, created.text);
  assert.equal(created.setCookies.length, 0, 'phiên còn hạn thì không đặt lại cookie');
});

test('UC-01 liên kết chỉ đổi được một phiên (A3): xác nhận lần hai bị từ chối', async () => {
  const { m } = await login('mot-lan@example.com');
  const again = await call('GET', tokenHashFrom(m.redirectTo, m.tokenHash));
  assert.equal(again.status, 302);
  assert.equal(again.setCookies.length, 0);
  const invalid = await confirmLink(again.location);
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.error.code, 'ERR_AUTH_LINK');
  assert.equal(invalid.setCookies.length, 0);
});

test('UC-01 callback lỗi: thiếu token_hash, sai type hoặc token quá dài → /login?error=ERR_AUTH_LINK (E1)', async () => {
  for (const q of [
    '',
    '?type=email',
    '?token_hash=abc',
    '?token_hash=abc&type=magiclink',
    '?token_hash=' + 'a'.repeat(501) + '&type=email',
  ]) {
    const r = await call('GET', '/auth/callback' + q);
    assert.equal(r.status, 302, q.slice(0, 40));
    assert.equal(r.location, ORIGIN + '/login?error=ERR_AUTH_LINK', q.slice(0, 40));
    assert.equal(r.setCookies.length, 0);
  }
});

test('UC-01 callback: loại xác thực không được hỗ trợ bị từ chối và KHÔNG tiêu thụ liên kết', async () => {
  const before = fake.sent.length;
  await call('POST', '/api/auth/email-link', { body: { email: 'sai-type@example.com' } });
  const m = fake.sent[before]!;
  for (const type of ['email_change', 'magiclink', '']) {
    const r = await call('GET', tokenHashFrom(m.redirectTo, m.tokenHash, type));
    assert.equal(r.location, ORIGIN + '/login?error=ERR_AUTH_LINK', type);
    assert.equal(r.setCookies.length, 0);
  }
  const page = await call('GET', tokenHashFrom(m.redirectTo, m.tokenHash));
  assert.equal(
    (await confirmLink(page.location)).setCookies.length,
    2,
    'liên kết vẫn dùng được với type đúng',
  );
});

test('UC-01 dịch vụ xác thực lỗi khi xác minh → 500 ERR_INTERNAL, không cookie', async () => {
  fake.st.failVerify = true;
  try {
    const r = await call('POST', '/api/auth/email-verify', { body: { tokenHash: 'x' } });
    assert.equal(r.status, 500);
    assert.equal(r.json.error.code, 'ERR_INTERNAL');
    assert.equal(r.setCookies.length, 0);
    const line = logs.filter((l) => l.useCase === 'UC-01 verifyEmail').at(-1)!;
    assert.equal(line.errorCode, 'ERR_INTERNAL');
    assert.equal(line.level, 'error');
    assert.equal(line.status, 500);
  } finally {
    fake.st.failVerify = false;
  }
});

test('UC-01 gửi liên kết: phản hồi giống hệt cho email đã có và chưa có tài khoản', async () => {
  fake.users.set('da-co@example.com', uuid());
  const a = await call('POST', '/api/auth/email-link', { body: { email: 'da-co@example.com' } });
  const b = await call('POST', '/api/auth/email-link', { body: { email: 'chua-co@example.com' } });
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.deepEqual(a.json, { sent: true });
  assert.deepEqual(a.json, b.json);
  assert.equal(a.setCookies.length, 0);
});

test('UC-01 email được chuẩn hóa chữ thường và bỏ khoảng trắng; thiếu Origin → 403', async () => {
  const n = fake.sent.length;
  assert.equal(
    (await call('POST', '/api/auth/email-link', { body: { email: ' Binh@Example.COM ' } })).status,
    200,
  );
  assert.equal(fake.sent[n]!.email, 'binh@example.com');
  const noOrigin = await call('POST', '/api/auth/email-link', {
    body: { email: 'x@example.com' },
    origin: null,
  });
  assert.equal(noOrigin.status, 403);
  const other = await call('POST', '/api/auth/email-link', {
    body: { email: 'x@example.com' },
    origin: 'https://evil.test',
  });
  assert.equal(other.status, 403);
  assert.equal(fake.sent.length, n + 1, 'bị chặn ở cổng thì không gửi thư');
});

test('UC-01 kiểm tra đầu vào: email sai dạng, thừa khóa, quá dài → 400 ERR_VALIDATION và không gửi thư', async () => {
  const n = fake.sent.length;
  for (const body of [
    { email: 'khong-phai-email' },
    {},
    { email: 5 },
    { email: 'a@b.vn', extra: 1 },
    { email: 'a'.repeat(250) + '@b.vn' },
    { email: 'a@b.vn', next: 'x'.repeat(501) },
  ]) {
    const r = await call('POST', '/api/auth/email-link', { body });
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 50));
    assert.equal(r.json.error.code, 'ERR_VALIDATION');
  }
  assert.equal(fake.sent.length, n);
});

test('UC-01 giới hạn: 5 lần/giờ cho mỗi cặp email+IP, lần 6 → 429 và không gửi thêm', async () => {
  const ip = randomUUID(),
    email = 'gioi-han@example.com',
    n = fake.sent.length;
  for (let i = 0; i < 5; i++)
    assert.equal((await call('POST', '/api/auth/email-link', { body: { email }, ip })).status, 200);
  const r = await call('POST', '/api/auth/email-link', { body: { email }, ip });
  assert.equal(r.status, 429);
  assert.equal(r.json.error.code, 'ERR_RATE_LIMIT');
  assert.equal(fake.sent.length, n + 5);
  assert.equal(
    (await call('POST', '/api/auth/email-link', { body: { email }, ip: randomUUID() })).status,
    200,
    'IP khác không bị ảnh hưởng',
  );
});

test('UC-01 giới hạn: 30 lần/giờ cho mỗi IP dù đổi email, lần 31 → 429', async () => {
  const ip = randomUUID();
  for (let i = 0; i < 30; i++)
    assert.equal(
      (await call('POST', '/api/auth/email-link', { body: { email: `ip${i}@example.com` }, ip })).status,
      200,
      'lần ' + i,
    );
  assert.equal(
    (await call('POST', '/api/auth/email-link', { body: { email: 'ip-moi@example.com' }, ip })).status,
    429,
  );
});

test('UC-01 dịch vụ gửi thư lỗi → 502 ERR_EMAIL_SEND (E2); dịch vụ yêu cầu chờ → 429 ERR_RATE_LIMIT (A2)', async () => {
  fake.st.failSend = true;
  try {
    const r = await call('POST', '/api/auth/email-link', { body: { email: 'loi@example.com' } });
    assert.equal(r.status, 502);
    assert.equal(r.json.error.code, 'ERR_EMAIL_SEND');
  } finally {
    fake.st.failSend = false;
  }
  fake.st.rateLimitSend = true;
  try {
    const r = await call('POST', '/api/auth/email-link', { body: { email: 'cho@example.com' } });
    assert.equal(r.status, 429);
    assert.equal(r.json.error.code, 'ERR_RATE_LIMIT');
  } finally {
    fake.st.rateLimitSend = false;
  }
});

test('UC-01 nghiệm thu: địa chỉ chuyển hướng độc hại không bao giờ ra khỏi tên miền ứng dụng (cả trong redirectTo lẫn bước chuyển hướng cuối)', async () => {
  const evil = [
    '//evil.com',
    'https://evil.com',
    '/\\evil.com',
    '/..//evil.com',
    'javascript:alert(1)',
    '///evil.com/x',
  ];
  for (const [i, next] of evil.entries()) {
    const { m, cb } = await login(`redirect${i}@example.com`, next);
    assert.ok(m.redirectTo.startsWith(ORIGIN + '/auth/callback?next='), m.redirectTo);
    assert.equal(new URL(m.redirectTo).origin, ORIGIN);
    assert.equal(new URL(m.redirectTo).searchParams.get('next'), '/', next);
    assert.equal(cb.json.redirectTo, '/', next);
  }
  // Kẻ tấn công tự dựng liên kết callback với next độc hại: vẫn không ra ngoài.
  const h = 'th_' + randomUUID();
  fake.users.set('tay@example.com', uuid());
  fake.links.set(h, 'tay@example.com');
  const r = await call(
    'GET',
    `/auth/callback?token_hash=${h}&type=email&next=${encodeURIComponent('//evil.com/steal')}`,
  );
  assert.equal(r.status, 302);
  assert.equal((await confirmLink(r.location)).json.redirectTo, '/');
});

test('phiên: access token hết hạn → dùng refresh token, trả cookie mới (xoay vòng) và vẫn xử lý được yêu cầu', async () => {
  const { cb } = await login('lam-moi@example.com');
  const oldAt = cookieVal(cb.setCookies, 'ck_at')!,
    oldRt = cookieVal(cb.setCookies, 'ck_rt')!;
  fake.access.delete(oldAt); // hết hạn
  const r = await call('POST', '/api/trips', { cookie: jar(cb.setCookies), key: uuid(), body: trip });
  assert.equal(r.status, 201, r.text);
  const newAt = cookieVal(r.setCookies, 'ck_at'),
    newRt = cookieVal(r.setCookies, 'ck_rt');
  assert.ok(newAt && newRt && newAt !== oldAt && newRt !== oldRt);
  assert.equal(fake.refresh.has(oldRt), false, 'refresh token cũ phải chết');
  // Cookie mới dùng được; cookie cũ thì không (refresh token đã xoay).
  assert.equal((await call('GET', '/api/trips', { cookie: `ck_at=${newAt}; ck_rt=${newRt}` })).status, 200);
});

test('phiên: cookie mới vẫn được gửi khi yêu cầu bị lỗi (nếu không, refresh token đã xoay sẽ mất)', async () => {
  const { cb } = await login('xoay-loi@example.com');
  fake.access.delete(cookieVal(cb.setCookies, 'ck_at')!);
  const r = await call('POST', '/api/trips', { cookie: jar(cb.setCookies), key: uuid(), body: { name: '' } }); // sai đầu vào
  assert.equal(r.status, 400);
  assert.ok(
    cookieVal(r.setCookies, 'ck_at') && cookieVal(r.setCookies, 'ck_rt'),
    'phải kèm cookie phiên mới',
  );
});

test('phiên: access và refresh đều hỏng → 401, phản hồi cũ không xóa cookie mới', async () => {
  const r = await call('GET', '/api/trips', { cookie: 'ck_at=rác; ck_rt=rác' });
  assert.equal(r.status, 401);
  assert.equal(r.json.error.code, 'ERR_UNAUTHENTICATED');
  assert.equal(r.setCookies.length, 0);
  const none = await call('GET', '/api/trips');
  assert.equal(none.status, 401);
  assert.equal(none.setCookies.length, 0, 'không có cookie thì không đặt gì');
});

test('UC-17 xóa tài khoản qua HTTP: gọi deleteUser đúng người và xóa cookie phiên người tổ chức', async () => {
  const { cb } = await login('xoa@example.com');
  const userId = fake.users.get('xoa@example.com')!;
  const created = await call('POST', '/api/trips', { cookie: jar(cb.setCookies), key: uuid(), body: trip });
  assert.equal(
    (await call('POST', `/api/trips/${created.json.tripId}/cancel`, { cookie: jar(cb.setCookies), body: {} }))
      .status,
    200,
  );
  const r = await call('DELETE', '/api/account', { cookie: jar(cb.setCookies), body: {} });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(fake.deleted, [userId]);
  for (const n of ['ck_at', 'ck_rt'])
    assert.ok(
      r.setCookies.some((c) => c.startsWith(n + '=;') && c.includes('Max-Age=0')),
      n,
    );
});

test('UC-17 xóa tài khoản: dịch vụ xác thực lỗi → 500 ERR_INTERNAL và cookie vẫn còn (để thử lại)', async () => {
  const { cb } = await login('xoa-loi@example.com');
  fake.st.failDelete = true;
  try {
    const r = await call('DELETE', '/api/account', { cookie: jar(cb.setCookies), body: {} });
    assert.equal(r.status, 500);
    assert.equal(r.json.error.code, 'ERR_INTERNAL');
    assert.ok(!r.setCookies.some((c) => c.startsWith('ck_at=;')));
  } finally {
    fake.st.failDelete = false;
  }
});

test('nhật ký không chứa email, token_hash hay token phiên', async () => {
  const text = JSON.stringify(logs);
  assert.ok(logs.length > 10);
  for (const s of ['@example.com', 'th_', 'at_', 'rt_', 'token_hash=']) assert.ok(!text.includes(s), s);
  assert.ok(
    logs.some((l) => l.route === 'GET /auth/callback'),
    'ghi theo mẫu đường dẫn',
  );
});

test('chưa cấu hình dịch vụ xác thực → email-link trả ERR_INTERNAL, callback về /login?error=ERR_INTERNAL', async () => {
  const bare = createHandler({
    ctx: baseCtx,
    appOrigin: ORIGIN,
    secureCookies: true,
    log: () => {},
    auth: { identify: async () => undefined },
    limiter: pgRateLimiter(pool, baseCtx.now),
    getIp: () => randomUUID(),
  });
  const h = { origin: ORIGIN, 'content-type': 'application/json' };
  const a = await bare(
    new Request('http://localhost/api/auth/email-link', {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ email: 'a@b.vn' }),
    }),
  );
  assert.equal(a.status, 500);
  const b = await bare(new Request('http://localhost/auth/callback?token_hash=x&type=email'));
  assert.equal(b.headers.get('location'), ORIGIN + '/login?error=ERR_INTERNAL');
});

test('đăng xuất: xóa cookie, hủy phiên ở dịch vụ xác thực; không cần đăng nhập; thiếu Origin → 403', async () => {
  const { cb } = await login('dang-xuat@example.com');
  const at = cookieVal(cb.setCookies, 'ck_at')!;
  assert.equal((await call('GET', '/api/trips', { cookie: jar(cb.setCookies) })).status, 200);
  const r = await call('POST', '/api/auth/logout', { cookie: jar(cb.setCookies), body: {} });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  for (const n of ['ck_at', 'ck_rt'])
    assert.ok(
      r.setCookies.some((c) => c.startsWith(n + '=;') && c.includes('Max-Age=0')),
      n,
    );
  assert.deepEqual(
    fake.signedOut.filter((x) => x === at),
    [at],
  );
  assert.equal(fake.access.has(at), false);
  const none = await call('POST', '/api/auth/logout', { body: {} });
  assert.equal(none.status, 200, 'đăng xuất khi chưa đăng nhập vẫn là thành công');
  assert.equal(
    (await call('POST', '/api/auth/logout', { cookie: jar(cb.setCookies), body: {}, origin: null })).status,
    403,
  );
  assert.equal(
    (
      await call('POST', '/api/auth/logout', {
        cookie: jar(cb.setCookies),
        body: {},
        origin: 'https://evil.test',
      })
    ).status,
    403,
  );
});

test('đăng xuất: dịch vụ xác thực lỗi vẫn xóa cookie và trả 200', async () => {
  const { cb } = await login('dang-xuat-loi@example.com');
  const orig = fake.svc.signOut;
  fake.svc.signOut = async () => {
    throw new Error('boom');
  };
  try {
    const r = await call('POST', '/api/auth/logout', { cookie: jar(cb.setCookies), body: {} });
    assert.equal(r.status, 200);
    assert.ok(r.setCookies.some((c) => c.startsWith('ck_at=;')));
  } finally {
    fake.svc.signOut = orig;
  }
});

test('GET /api/health: 200 { ok: true }, không cần danh tính, không lộ gì thêm', async () => {
  const r = await call('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.equal(r.setCookies.length, 0);
});
