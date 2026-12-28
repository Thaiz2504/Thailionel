import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ctx, pool, clock, uuid, iso, D, H, opt } from './helpers.ts';
import { createHandler } from '../../src/server/http/handler.ts';
import { pgRateLimiter } from '../../src/server/http/rateLimit.ts';
import type { LogLine } from '../../src/server/http/types.ts';
import { createRecoveryLink } from '../../src/server/application/uc05-recovery.ts';

after(() => pool.end());

const ORIGIN = 'https://app.test';
const logs: LogLine[] = [];
const handler = createHandler({
  ctx,
  appOrigin: ORIGIN,
  secureCookies: true,
  log: (l) => logs.push(l),
  auth: {
    identify: async (req) => {
      const u = req.headers.get('x-test-user');
      return u ? { userId: u } : undefined;
    },
  },
  limiter: pgRateLimiter(pool, ctx.now),
  getIp: (req) => req.headers.get('x-test-ip') ?? 'unknown',
});

type Opts = {
  user?: string;
  cookie?: Record<string, string>;
  body?: unknown;
  raw?: string;
  origin?: string | null;
  ip?: string;
  key?: string;
  ct?: string | null;
  headers?: Record<string, string>;
};
async function call(method: string, path: string, o: Opts = {}) {
  const h = new Headers(o.headers);
  if (method !== 'GET' && o.origin !== null) h.set('origin', o.origin ?? ORIGIN);
  if (o.user) h.set('x-test-user', o.user);
  h.set('x-test-ip', o.ip ?? randomUUID()); // mỗi yêu cầu một IP riêng, trừ khi test chủ động dùng chung
  if (o.cookie)
    h.set(
      'cookie',
      Object.entries(o.cookie)
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
    );
  if (o.key) h.set('idempotency-key', o.key);
  let body: string | undefined = o.raw;
  if (o.body !== undefined) body = JSON.stringify(o.body);
  if (body !== undefined && o.ct !== null) h.set('content-type', o.ct ?? 'application/json');
  const res = await handler(new Request('http://localhost' + path, { method, headers: h, body }));
  const text = await res.text();
  return {
    res,
    status: res.status,
    text,
    json: text ? JSON.parse(text) : undefined,
    setCookies: res.headers.getSetCookie(),
  };
}
const cookieOf = (setCookies: string[], tripId: string): string | undefined =>
  setCookies
    .find((c) => c.startsWith('ck_s_' + tripId + '='))
    ?.split(';')[0]!
    .split('=')[1];
const trip = { name: 'Đà Lạt', displayName: 'An', windowStart: '2026-12-10', windowEnd: '2026-12-14' };

async function setup() {
  const user = uuid();
  const c = await call('POST', '/api/trips', { user, key: uuid(), body: trip });
  const tripId = c.json.tripId as string;
  const inv = await call('GET', `/api/trips/${tripId}/invite`, { user });
  return { user, tripId, token: inv.json.token as string };
}
async function joinHttp(token: string, name: string, ip?: string) {
  const r = await call('POST', `/api/invites/${token}/join`, {
    key: uuid(),
    body: { displayName: name, consent: true },
    ip,
  });
  return {
    ...r,
    tripId: r.json?.tripId as string,
    memberId: r.json?.memberId as string,
    cookieToken: r.json ? cookieOf(r.setCookies, r.json.tripId) : undefined,
  };
}

test('luồng đầy đủ qua HTTP: tạo kèo → mời → tham gia → khai ngày → mở bầu → bỏ phiếu → chốt → xác nhận → đóng', async () => {
  const user = uuid();
  const created = await call('POST', '/api/trips', { user, key: uuid(), body: trip });
  assert.equal(created.status, 201);
  const tripId = created.json.tripId as string;
  assert.equal((await call('GET', '/api/trips', { user })).json.trips.length, 1);
  const token = (await call('GET', `/api/trips/${tripId}/invite`, { user })).json.token as string;
  const info = await call('GET', `/api/invites/${token}`);
  assert.equal(info.status, 200);
  assert.equal(info.json.accepting, true);

  const j = await joinHttp(token, 'Bình');
  assert.equal(j.status, 200);
  assert.ok(j.cookieToken, 'phải có cookie phiên cho đúng kèo này');
  const bob = { ['ck_s_' + tripId]: j.cookieToken! };
  assert.ok(!j.text.includes(j.cookieToken!), 'token phiên không được nằm trong thân phản hồi');

  const ov = await call('GET', `/api/trips/${tripId}`, { cookie: bob });
  assert.equal(ov.json.role, 'MEMBER');
  assert.equal(
    (
      await call('PUT', `/api/trips/${tripId}/me/availability`, {
        cookie: bob,
        body: { days: ['2026-12-11'], budgetVnd: 2_000_000 },
      })
    ).status,
    200,
  );
  const version = (await call('GET', `/api/trips/${tripId}`, { user })).json.trip.version;
  assert.equal(
    (await call('PATCH', `/api/trips/${tripId}`, { user, body: { name: 'Đà Lạt 3N2Đ', version } })).json.name,
    'Đà Lạt 3N2Đ',
  );

  const poll = await call('POST', `/api/trips/${tripId}/poll`, {
    user,
    body: { options: [opt(1), opt(2)], voteDeadline: iso(D) },
  });
  assert.equal(poll.status, 200);
  const [a] = poll.json.optionIds as string[];
  const ballot = await call('PUT', `/api/trips/${tripId}/me/ballot`, {
    cookie: bob,
    body: { optionIds: [a], noneOfThem: false },
  });
  assert.equal(ballot.json.tally.total, 1);
  const early = await call('POST', `/api/trips/${tripId}/finalize`, {
    user,
    body: { optionId: a, confirmDeadline: iso(2 * D) },
  });
  assert.equal(early.status, 409);
  assert.equal(early.json.error.code, 'ERR_CONFIRM_REQUIRED');
  assert.deepEqual(early.json.error.details.reasons, ['EARLY']);
  const fin = await call('POST', `/api/trips/${tripId}/finalize`, {
    user,
    body: { optionId: a, confirmDeadline: iso(2 * D), confirm: ['EARLY'] },
  });
  assert.equal(fin.json.status, 'FINALIZED');
  assert.equal(
    (
      await call('PUT', `/api/trips/${tripId}/me/participation`, {
        cookie: bob,
        body: { participation: 'JOINED' },
      })
    ).json.going.length,
    1,
  );
  assert.equal((await call('POST', `/api/trips/${tripId}/close`, { user })).json.status, 'CLOSED'); // thân rỗng được chấp nhận
});

test('lỗi có đúng định dạng và mã HTTP; requestId khớp header; header an toàn', async () => {
  const s = await setup();
  const r = await call('GET', `/api/trips/${s.tripId}`); // không có danh tính
  assert.equal(r.status, 401);
  assert.deepEqual(Object.keys(r.json), ['error']);
  assert.equal(r.json.error.code, 'ERR_UNAUTHENTICATED');
  assert.equal(r.json.error.requestId, r.res.headers.get('x-request-id'));
  assert.match(r.json.error.requestId, /^req_[0-9a-f]{12}$/);
  assert.equal(r.res.headers.get('cache-control'), 'no-store');
  assert.equal(r.res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.res.headers.get('referrer-policy'), 'no-referrer');
  assert.match(r.res.headers.get('content-type')!, /^application\/json/);
  assert.equal((await call('GET', `/api/trips/${s.tripId}`, { user: uuid() })).status, 404); // đã đăng nhập nhưng ngoài kèo
  assert.equal((await call('GET', `/api/invites/khong-co`)).json.error.code, 'ERR_LINK_INVALID');
  const bad = await call('POST', '/api/trips', { user: s.user, key: uuid(), body: { ...trip, name: '' } });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, 'ERR_VALIDATION');
  assert.equal((await call('POST', `/api/trips/${s.tripId}/cancel`, { user: s.user })).status, 200);
  assert.equal((await call('POST', `/api/trips/${s.tripId}/cancel`, { user: s.user })).status, 409); // ERR_STATE
});

test('Origin: yêu cầu đổi dữ liệu sai hoặc thiếu Origin bị chặn trước khi đụng tới dữ liệu; đọc thì không cần', async () => {
  const user = uuid();
  for (const origin of ['https://evil.test', 'https://app.test.evil.test', 'http://app.test', null]) {
    const r = await call('POST', '/api/trips', { user, key: uuid(), body: trip, origin });
    assert.equal(r.status, 403, String(origin));
    assert.equal(r.json.error.code, 'ERR_FORBIDDEN');
  }
  assert.equal(
    (await pool.query('select count(*)::int n from trips where organizer_user_id = $1', [user])).rows[0].n,
    0,
  );
  assert.equal((await call('GET', '/api/trips', { user })).status, 200); // GET không cần Origin
  assert.equal((await call('POST', '/api/trips', { user, key: uuid(), body: trip })).status, 201);
});

test('giới hạn tần suất: link mời 30/phút/IP, link khôi phục 10/phút/IP, ghi 60/phút/người; có Retry-After; đổi cửa sổ thì hết', async () => {
  const ip = 'ip-link-' + uuid();
  for (let i = 0; i < 30; i++) assert.equal((await call('GET', '/api/invites/khong-co', { ip })).status, 404);
  const over = await call('GET', '/api/invites/khong-co', { ip });
  assert.equal(over.status, 429);
  assert.equal(over.json.error.code, 'ERR_RATE_LIMIT');
  assert.ok(Number(over.res.headers.get('retry-after')) >= 1);
  assert.equal((await call('GET', '/api/invites/khong-co', { ip: 'ip-khac-' + uuid() })).status, 404); // IP khác không bị ảnh hưởng
  const t0 = clock.t;
  clock.t = new Date(t0.getTime() + 61_000);
  assert.equal((await call('GET', '/api/invites/khong-co', { ip })).status, 404); // sang cửa sổ mới
  clock.t = t0;

  const ip2 = 'ip-rec-' + uuid();
  for (let i = 0; i < 10; i++)
    assert.equal(
      (await call('POST', '/api/recovery/redeem', { ip: ip2, body: { token: 'x' } })).json.error.code,
      'ERR_RECOVERY_INVALID',
    );
  assert.equal((await call('POST', '/api/recovery/redeem', { ip: ip2, body: { token: 'x' } })).status, 429);

  const u1 = uuid(),
    u2 = uuid(),
    fake = uuid();
  for (let i = 0; i < 60; i++)
    assert.equal((await call('POST', `/api/trips/${fake}/close`, { user: u1 })).status, 404);
  assert.equal((await call('POST', `/api/trips/${fake}/close`, { user: u1 })).status, 429);
  assert.equal((await call('POST', `/api/trips/${fake}/close`, { user: u2 })).status, 404); // người khác không bị ảnh hưởng
  const ipW = 'ip-w-' + uuid();
  for (let i = 0; i < 60; i++)
    assert.equal((await call('POST', `/api/trips/${fake}/close`, { ip: ipW })).status, 401);
  assert.equal((await call('POST', `/api/trips/${fake}/close`, { ip: ipW })).status, 429); // chưa đăng nhập: tính theo IP
});

test('cookie: cờ HttpOnly, SameSite=Lax, Secure, Max-Age 90 ngày; chỉ dùng đúng kèo; làm mới khi còn dùng', async () => {
  const a = await setup(),
    b = await setup();
  const j = await joinHttp(a.token, 'Bình');
  const sc = j.setCookies.find((c) => c.startsWith('ck_s_' + a.tripId))!;
  for (const flag of ['HttpOnly', 'SameSite=Lax', 'Secure', 'Path=/', 'Max-Age=7776000'])
    assert.ok(sc.includes(flag), flag);
  assert.equal(j.setCookies.length, 1);
  assert.equal(
    (await call('GET', `/api/trips/${b.tripId}`, { cookie: { ['ck_s_' + a.tripId]: j.cookieToken! } }))
      .status,
    401,
  ); // cookie kèo A không có tác dụng ở kèo B
  assert.equal(
    (await call('GET', `/api/trips/${b.tripId}`, { cookie: { ['ck_s_' + b.tripId]: j.cookieToken! } }))
      .status,
    401,
  ); // token của A đặt nhầm tên cookie B
  assert.equal(
    (await call('GET', `/api/trips/${a.tripId}`, { cookie: { ['ck_s_' + a.tripId]: 'rac' } })).status,
    401,
  );
  const ok = await call('GET', `/api/trips/${a.tripId}`, {
    cookie: { ['ck_s_' + a.tripId]: j.cookieToken! },
  });
  assert.equal(ok.status, 200);
  assert.equal(cookieOf(ok.setCookies, a.tripId), j.cookieToken); // gia hạn cùng token
  assert.equal(
    (await call('GET', `/api/trips/${a.tripId}`, { cookie: { ['ck_s_' + a.tripId]: 'rac' }, user: uuid() }))
      .status,
    404,
  );
});

test('một trình duyệt tham gia hai kèo: mỗi kèo dùng đúng cookie của nó, bất kể thứ tự cookie', async () => {
  const a = await setup(),
    b = await setup();
  const ja = await joinHttp(a.token, 'Bình'),
    jb = await joinHttp(b.token, 'Bình');
  const both = { ['ck_s_' + a.tripId]: ja.cookieToken!, ['ck_s_' + b.tripId]: jb.cookieToken! };
  const reversed = { ['ck_s_' + b.tripId]: jb.cookieToken!, ['ck_s_' + a.tripId]: ja.cookieToken! };
  for (const jar of [both, reversed]) {
    assert.equal((await call('GET', `/api/trips/${a.tripId}`, { cookie: jar })).json.trip.id, a.tripId);
    assert.equal((await call('GET', `/api/trips/${b.tripId}`, { cookie: jar })).json.trip.id, b.tripId);
  }
  const out = await call('GET', `/api/trips/${b.tripId}`, { cookie: both });
  assert.equal(out.setCookies.length, 1);
  assert.equal(cookieOf(out.setCookies, b.tripId), jb.cookieToken); // chỉ làm mới cookie của kèo đang gọi
});

test('tham gia qua HTTP: phát lại cùng khóa đổi phiên; đã có phiên thì vào thẳng không đặt cookie mới', async () => {
  const s = await setup();
  const key = uuid();
  const body = { displayName: 'Bình', consent: true };
  const r1 = await call('POST', `/api/invites/${s.token}/join`, { key, body });
  const r2 = await call('POST', `/api/invites/${s.token}/join`, { key, body });
  assert.equal(r1.json.memberId, r2.json.memberId);
  const t1 = cookieOf(r1.setCookies, s.tripId),
    t2 = cookieOf(r2.setCookies, s.tripId);
  assert.ok(t1 && t2 && t1 !== t2);
  assert.equal(
    (await call('GET', `/api/trips/${s.tripId}`, { cookie: { ['ck_s_' + s.tripId]: t1 } })).status,
    401,
  ); // phiên cũ bị thu hồi
  const again = await call('POST', `/api/invites/${s.token}/join`, {
    key: uuid(),
    body: { displayName: 'Khác', consent: true },
    cookie: { ['ck_s_' + s.tripId]: t2 },
  });
  assert.equal(again.status, 200);
  assert.equal(again.json.memberId, r1.json.memberId); // A1
  assert.equal(cookieOf(again.setCookies, s.tripId), t2); // chỉ làm mới cookie cũ, không cấp phiên mới
  assert.equal(
    (await call('POST', `/api/invites/${s.token}/join`, { body })).json.error.code,
    'ERR_VALIDATION',
  ); // thiếu Idempotency-Key
  assert.equal(
    (await call('POST', `/api/invites/${s.token}/join`, { body, key: 'co dau cach' })).json.error.code,
    'ERR_VALIDATION',
  );
  assert.equal(
    (await call('POST', `/api/invites/${s.token}/join`, { body, key: 'k'.repeat(201) })).json.error.code,
    'ERR_VALIDATION',
  );
});

test('kèo không tồn tại trông giống kèo có thật: không danh tính 401, có danh tính ngoài kèo 404', async () => {
  const s = await setup(),
    ghost = uuid();
  for (const [method, path] of [
    ['GET', `/api/trips/${s.tripId}`],
    ['GET', `/api/trips/${s.tripId}/invite`],
    ['POST', `/api/trips/${s.tripId}/members/${uuid()}/recovery-links`],
    ['DELETE', `/api/trips/${s.tripId}/me/recovery-notice`],
    ['PUT', `/api/trips/${s.tripId}/me/ballot`],
  ] as const) {
    const body = path.endsWith('/ballot') ? { optionIds: [uuid()], noneOfThem: false } : undefined; // schema được kiểm trước resolveActor, nên thân phải đúng hình dạng
    const real = await call(method, path, { body }),
      none = await call(method, path.replace(s.tripId, ghost), { body });
    assert.equal(real.status, 401, path);
    assert.equal(none.status, 401, path);
    assert.deepEqual(none.json.error.code, real.json.error.code);
    const u = uuid();
    assert.equal(
      (await call(method, path, { user: u, body })).status,
      (await call(method, path.replace(s.tripId, ghost), { user: u, body })).status,
      path,
    ); // có danh tính: cùng 404
  }
});

test('tạo kèo cùng Idempotency-Key hai lần qua HTTP chỉ ra một kèo', async () => {
  const user = uuid(),
    key = uuid();
  const [a, b] = await Promise.all([
    call('POST', '/api/trips', { user, key, body: trip }),
    call('POST', '/api/trips', { user, key, body: trip }),
  ]);
  assert.equal(a.json.tripId, b.json.tripId);
  assert.equal(
    (await call('POST', '/api/trips', { user, key, body: { ...trip, name: 'Khác' } })).json.error.code,
    'ERR_IDEMPOTENCY',
  );
});

test('link khôi phục qua HTTP: tạo bởi chính mình, dùng đặt cookie mới, token không nằm trong phản hồi dùng', async () => {
  const s = await setup();
  const j = await joinHttp(s.token, 'Bình');
  const cred = { ['ck_s_' + s.tripId]: j.cookieToken! };
  const link = await call('POST', `/api/trips/${s.tripId}/members/${j.memberId}/recovery-links`, {
    cookie: cred,
  });
  assert.equal(link.status, 200);
  assert.ok(link.json.token);
  const red = await call('POST', '/api/recovery/redeem', { body: { token: link.json.token } });
  assert.equal(red.status, 200);
  assert.equal(red.json.tripId, s.tripId);
  const t = cookieOf(red.setCookies, s.tripId);
  assert.ok(t);
  assert.ok(!red.text.includes(t!));
  assert.equal(
    (await call('GET', `/api/trips/${s.tripId}`, { cookie: { ['ck_s_' + s.tripId]: t! } })).status,
    200,
  );
  assert.equal(
    (await call('POST', '/api/recovery/redeem', { body: { token: link.json.token } })).json.error.code,
    'ERR_RECOVERY_INVALID',
  );
  assert.equal(red.setCookies.length, 1);
  const ng = await call('POST', `/api/trips/${s.tripId}/members/${j.memberId}/recovery-links`, {
    user: s.user,
  });
  await call('POST', '/api/recovery/redeem', { body: { token: ng.json.token } });
  assert.equal(
    (
      await call('DELETE', `/api/trips/${s.tripId}/me/recovery-notice`, {
        cookie: {
          ['ck_s_' + s.tripId]: cookieOf(
            (
              await call('POST', '/api/recovery/redeem', {
                body: {
                  token: (
                    await call('POST', `/api/trips/${s.tripId}/members/${j.memberId}/recovery-links`, {
                      user: s.user,
                    })
                  ).json.token,
                },
              })
            ).setCookies,
            s.tripId,
          )!,
        },
      })
    ).status,
    200,
  );
});

test('ẩn danh qua HTTP xóa cookie của kèo; sau đó cookie cũ không còn dùng được', async () => {
  const s = await setup();
  const j = await joinHttp(s.token, 'Bình');
  const cred = { ['ck_s_' + s.tripId]: j.cookieToken! };
  const r = await call('POST', `/api/trips/${s.tripId}/me/anonymize`, { cookie: cred });
  assert.equal(r.status, 200);
  const clear = r.setCookies.find((c) => c.startsWith('ck_s_' + s.tripId + '='))!;
  assert.ok(clear.startsWith('ck_s_' + s.tripId + '=;') && clear.includes('Max-Age=0'));
  assert.equal((await call('GET', `/api/trips/${s.tripId}`, { cookie: cred })).status, 401);
  assert.equal(
    (await call('POST', `/api/trips/${s.tripId}/me/anonymize`, { user: s.user })).json.error.code,
    'ERR_FORBIDDEN',
  ); // người tổ chức
});

test('UC-18 qua PATCH và DELETE: chọn thao tác theo trường; trường lẫn lộn hoặc rỗng bị từ chối; DELETE poll nhận version qua body hoặc query', async () => {
  const s = await setup();
  const ver = async () =>
    (await call('GET', `/api/trips/${s.tripId}`, { user: s.user })).json.trip.version as number;
  const patch = (body: unknown) => call('PATCH', `/api/trips/${s.tripId}`, { user: s.user, body });
  assert.equal((await patch({ name: 'Mới', version: await ver() })).status, 200);
  assert.equal(
    (await patch({ name: 'Mới', voteDeadline: iso(D), version: 1 })).json.error.code,
    'ERR_VALIDATION',
  );
  assert.equal((await patch({})).json.error.code, 'ERR_VALIDATION');
  assert.equal((await patch([1])).json.error.code, 'ERR_VALIDATION');
  assert.equal(
    (await call('PATCH', `/api/trips/${s.tripId}`, { user: s.user })).json.error.code,
    'ERR_VALIDATION',
  ); // không có thân
  assert.equal((await patch({ voteDeadline: iso(D) })).json.error.code, 'ERR_STATE'); // chưa VOTING
  await call('POST', `/api/trips/${s.tripId}/poll`, {
    user: s.user,
    body: { options: [opt(1), opt(2)], voteDeadline: iso(D) },
  });
  assert.equal((await patch({ voteDeadline: iso(2 * D) })).status, 200);
  assert.equal((await patch({ confirmDeadline: iso(2 * D) })).json.error.code, 'ERR_STATE'); // chưa FINALIZED
  assert.equal(
    (await call('DELETE', `/api/trips/${s.tripId}/poll?version=${(await ver()) + 9}`, { user: s.user })).json
      .error.code,
    'ERR_VERSION',
  );
  assert.equal(
    (await call('DELETE', `/api/trips/${s.tripId}/poll`, { user: s.user, body: { version: await ver() } }))
      .json.status,
    'COLLECTING',
  );
  await call('POST', `/api/trips/${s.tripId}/poll`, {
    user: s.user,
    body: { options: [opt(1), opt(2)], voteDeadline: iso(D) },
  });
  assert.equal(
    (await call('DELETE', `/api/trips/${s.tripId}/poll?version=${await ver()}`, { user: s.user })).json
      .status,
    'COLLECTING',
  );
});

test('đầu vào hỏng: id không phải UUID 404, JSON sai, Content-Type sai, body quá lớn, route lạ, route cần đăng nhập tổ chức', async () => {
  const user = uuid(),
    s = await setup();
  assert.equal((await call('GET', '/api/trips/khong-phai-uuid', { user })).json.error.code, 'ERR_NOT_FOUND');
  assert.equal((await call('GET', `/api/trips/${s.tripId}/members/xyz`, { user })).status, 404);
  assert.equal((await call('DELETE', `/api/trips/${s.tripId}/members/xyz`, { user: s.user })).status, 404);
  assert.equal((await call('GET', '/api/khong-co', { user })).json.error.code, 'ERR_NOT_FOUND');
  assert.equal((await call('GET', '/api/trips/%E0%A4%A', { user })).status, 404); // phần trăm hỏng
  assert.equal(
    (await call('POST', '/api/trips', { user, key: uuid(), raw: '{hỏng', ct: 'application/json' })).json.error
      .code,
    'ERR_VALIDATION',
  );
  assert.equal(
    (await call('POST', '/api/trips', { user, key: uuid(), body: trip, ct: 'text/plain' })).json.error.code,
    'ERR_VALIDATION',
  );
  // thân hợp lệ về nội dung, chỉ độn khoảng trắng: chỉ giới hạn kích thước mới chặn được
  const padded = (n: number) => JSON.stringify(trip) + ' '.repeat(n);
  const big = await call('POST', '/api/trips', { user, key: uuid(), raw: padded(70_000) });
  assert.equal(big.status, 400);
  assert.equal(big.json.error.code, 'ERR_VALIDATION');
  assert.equal(
    (await pool.query('select count(*)::int n from trips where organizer_user_id = $1', [user])).rows[0].n,
    0,
  );
  assert.equal((await call('POST', '/api/trips', { user, key: uuid(), raw: padded(60_000) })).status, 201); // dưới giới hạn thì nhận
  assert.equal(
    (await call('POST', '/api/trips', { user, key: uuid(), raw: '"chuỗi"' })).json.error.code,
    'ERR_VALIDATION',
  );
  assert.equal((await call('GET', '/api/trips')).json.error.code, 'ERR_UNAUTHENTICATED');
  assert.equal((await call('DELETE', '/api/account')).json.error.code, 'ERR_UNAUTHENTICATED');
  assert.equal(
    (await call('POST', '/api/trips', { key: uuid(), body: trip })).json.error.code,
    'ERR_UNAUTHENTICATED',
  );
  assert.equal((await call('DELETE', '/api/account', { user: s.user })).json.error.code, 'ERR_ACTIVE_TRIPS');
  assert.equal((await call('PUT', '/api/trips', { user })).json.error.code, 'ERR_NOT_FOUND'); // sai phương thức
});

test('lỗi hệ thống: trả ERR_INTERNAL, không lộ nội dung lỗi; log chỉ ghi tên và mã, không ghi thông điệp', async () => {
  const broken = {
    ...ctx,
    pool: {
      connect: async () => {
        throw Object.assign(new Error('password=hunter2 host=db.internal'), { code: 'ECONNREFUSED' });
      },
    } as never,
  };
  const h = createHandler({
    ctx: broken,
    appOrigin: ORIGIN,
    secureCookies: true,
    log: (l) => logs.push(l),
    limiter: pgRateLimiter(pool, ctx.now),
    auth: { identify: async () => ({ userId: 'u' }) },
  });
  const res = await h(new Request(`http://localhost/api/trips/${uuid()}`, { headers: { 'x-test-ip': '1' } }));
  const text = await res.text();
  assert.equal(res.status, 500);
  assert.equal(JSON.parse(text).error.code, 'ERR_INTERNAL');
  assert.ok(!text.includes('hunter2') && !text.includes('db.internal'));
  const line = logs.at(-1)!;
  assert.equal(line.level, 'error');
  assert.deepEqual(line.cause, { name: 'Error', code: 'ECONNREFUSED' });
  assert.ok(!JSON.stringify(line).includes('hunter2'));
});

test('log mỗi yêu cầu có đủ trường và không chứa token mời, token phiên hay cookie', async () => {
  logs.length = 0;
  const s = await setup();
  const j = await joinHttp(s.token, 'Bình');
  const r = await call('GET', `/api/trips/${s.tripId}`, { cookie: { ['ck_s_' + s.tripId]: j.cookieToken! } });
  const line = logs.find((l) => l.requestId === r.res.headers.get('x-request-id'))!;
  assert.deepEqual(Object.keys(line).sort(), [
    'durationMs',
    'level',
    'requestId',
    'route',
    'status',
    'time',
    'tripId',
    'useCase',
  ]);
  assert.equal(line.route, 'GET /api/trips/:tripId');
  assert.equal(line.useCase, 'UC-06 getOverview');
  assert.equal(line.status, 200);
  assert.equal(line.level, 'info');
  const all = JSON.stringify(logs);
  assert.ok(!all.includes(s.token) && !all.includes(j.cookieToken!), 'log lộ token');
  assert.ok(logs.some((l) => l.route === 'POST /api/invites/:token/join' && l.tripId === s.tripId));
  assert.ok(logs.some((l) => l.errorCode === undefined && l.level === 'info'));
  const e = await call('GET', `/api/trips/${s.tripId}`);
  assert.equal(
    logs.find((l) => l.requestId === e.res.headers.get('x-request-id'))!.errorCode,
    'ERR_UNAUTHENTICATED',
  );
});

test('dữ liệu số dư lệch sổ cái: trả ERR_LEDGER_INVARIANT 500 và log mức alert', async () => {
  const s = await setup();
  const j = await joinHttp(s.token, 'Bình');
  const orgId = (await pool.query('select id from members where trip_id = $1 and is_organizer', [s.tripId]))
    .rows[0].id;
  const id = (
    await pool.query(
      "insert into expenses (trip_id, payer_member_id, amount_vnd, description, spent_on, created_by_member_id) values ($1,$2,100,'x','2026-12-10',$2) returning id",
      [s.tripId, orgId],
    )
  ).rows[0].id;
  await pool.query('insert into expense_shares values ($1,$2,60)', [id, j.memberId]); // phần chia 60 ≠ 100
  const r = await call('POST', `/api/trips/${s.tripId}/cancel`, { user: s.user });
  assert.equal(r.status, 500);
  assert.equal(r.json.error.code, 'ERR_LEDGER_INVARIANT');
  assert.equal(logs.find((l) => l.requestId === r.res.headers.get('x-request-id'))!.level, 'alert');
});
