// Kiểm thử khói ĐẦU-CUỐI: Next.js thật (next start) + PostgreSQL thật + Supabase Auth GIẢ (máy chủ HTTP nhỏ ở dưới).
// Chạy: npm run build && npm run test:smoke. Chứng minh lớp bọc Next, cookie, chuyển hướng và các API nối với nhau đúng.
// Không chứng minh được hành vi của Supabase thật: việc đó phải thử tay (xem README, mục "Thử với Supabase thật").
import { createServer } from 'node:http';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const APP_PORT = Number(process.env.CK_SMOKE_PORT ?? 3917),
  APP = `http://127.0.0.1:${APP_PORT}`;
const UID = randomUUID();
const links = new Map<string, string>(),
  access = new Set<string>(),
  refresh = new Set<string>();
let lastRedirect = '',
  lastHash = '',
  deleted = 0,
  signedOut = 0;
const mint = () => {
  const a = 'at_' + randomUUID(),
    r = 'rt_' + randomUUID();
  access.add(a);
  refresh.add(r);
  return { access_token: a, refresh_token: r, expires_in: 3600, user: { id: UID } };
};
const send = (res: import('node:http').ServerResponse, st: number, b: unknown) => {
  res.writeHead(st, { 'content-type': 'application/json' });
  res.end(JSON.stringify(b));
};

const authServer = createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    const u = new URL(req.url!, 'http://x');
    const body = raw ? JSON.parse(raw) : {};
    const bearer = (req.headers.authorization ?? '').replace('Bearer ', '');
    if (u.pathname === '/auth/v1/otp') {
      lastRedirect = u.searchParams.get('redirect_to')!;
      const h = 'th_' + randomUUID();
      links.set(h, body.email);
      lastHash = h;
      return send(res, 200, {});
    }
    if (u.pathname === '/auth/v1/verify') {
      const hash =
        body.token_hash ??
        (body.token === '012345' && [...links].find(([, email]) => email === body.email)?.[0]);
      if (!links.delete(hash)) return send(res, 403, {});
      return send(res, 200, mint());
    }
    if (u.pathname === '/auth/v1/user')
      return access.has(bearer) ? send(res, 200, { id: UID }) : send(res, 401, {});
    if (u.pathname === '/auth/v1/logout') {
      signedOut++;
      access.delete(bearer);
      return send(res, 204, {});
    }
    if (u.pathname === '/auth/v1/token') {
      if (!refresh.delete(body.refresh_token)) return send(res, 400, {});
      return send(res, 200, mint());
    }
    if (u.pathname.startsWith('/auth/v1/admin/users/')) {
      deleted++;
      return send(res, 200, {});
    }
    send(res, 404, {});
  });
});

const cookieJar = (sc: string[]) => sc.map((c) => c.split(';')[0]).join('; ');
async function api(method: string, path: string, o: { cookie?: string; body?: unknown; key?: boolean } = {}) {
  const h: Record<string, string> = { origin: APP };
  if (o.cookie) h.cookie = o.cookie;
  if (o.body !== undefined) h['content-type'] = 'application/json';
  if (o.key) h['idempotency-key'] = randomUUID();
  const res = await fetch(APP + path, {
    method,
    headers: h,
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  return {
    res,
    status: res.status,
    json: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : undefined,
    cookies: res.headers.getSetCookie(),
  };
}
const step = (n: string) => console.log('•', n);

let next: ChildProcess | undefined;
let appLog = '';

async function main() {
  // Cổng bận nghĩa là còn tiến trình cũ: dừng ngay thay vì thử nhầm vào máy chủ cũ với CSDL đã mất.
  const busy = await fetch(APP + '/api/health', { signal: AbortSignal.timeout(2000) }).then(
    () => true,
    (e) => e?.name === 'TimeoutError',
  );
  if (busy) throw new Error(`Cổng ${APP_PORT} đang có máy chủ khác chạy. Hãy dừng nó rồi chạy lại.`);
  authServer.listen(0, '127.0.0.1');
  await once(authServer, 'listening');
  const address = authServer.address();
  assert.ok(address && typeof address !== 'string');
  const env = {
    ...process.env,
    PORT: String(APP_PORT),
    APP_ORIGIN: APP,
    APP_MAINTENANCE: '0',
    AUTH_PROVIDER: 'supabase',
    INVITE_SECRET: 'smoke-secret',
    SUPABASE_URL: `http://127.0.0.1:${address.port}`,
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_smoke',
    SUPABASE_SECRET_KEY: 'sb_secret_smoke',
    DATABASE_URL: `postgres:///${process.env.PGDATABASE}?host=${encodeURIComponent(process.env.PGHOST!)}&port=${process.env.PGPORT}&user=${process.env.PGUSER}`,
    NEXT_TELEMETRY_DISABLED: '1',
  };
  next = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)],
    { env, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  next.on('error', (error) => {
    appLog += error.message;
  });
  next.stdout?.on('data', (data) => {
    appLog += data;
  });
  next.stderr?.on('data', (data) => {
    appLog += data;
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(APP + '/login', { signal: AbortSignal.timeout(2000) })).ok) break;
    } catch {
      /* chưa lên */
    }
    if (next.exitCode !== null || i === 59) throw new Error('Next không khởi động được:\n' + appLog);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  step('trang chủ và đăng nhập chạy, trang đăng nhập hiện thông báo lỗi');
  assert.equal((await fetch(APP + '/')).status, 200);
  const lp = await (await fetch(APP + '/login?error=ERR_AUTH_LINK')).text();
  assert.ok(lp.includes('hết hạn hoặc đã được dùng'));
  const registration = await fetch(APP + '/login?mode=register&next=%2Ftrips');
  assert.equal(registration.status, 200);
  const registrationPage = await registration.text();
  assert.ok(registrationPage.includes('Tạo tài khoản'));
  assert.ok(registrationPage.includes('Nhập lại mật khẩu'));
  assert.ok(registrationPage.includes('new-password'));
  assert.ok(registrationPage.includes('Bật đèn, xem mật khẩu'));
  assert.ok(registrationPage.includes('data-lamp="off"'));

  step('UC-01: gửi liên kết → mở liên kết để xem trang xác nhận → xác nhận mới nhận cookie phiên');
  const noOrigin = await fetch(APP + '/api/auth/email-link', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'an@example.com' }),
  });
  assert.equal(noOrigin.status, 403);
  const sent = await api('POST', '/api/auth/email-link', {
    body: { email: 'an@example.com', next: '/trips' },
  });
  assert.deepEqual(sent.json, { sent: true });
  assert.equal(new URL(lastRedirect).searchParams.get('next'), '/trips');
  const cbUrl = new URL(lastRedirect);
  cbUrl.searchParams.set('token_hash', lastHash);
  cbUrl.searchParams.set('type', 'email');
  const cb = await fetch(APP + cbUrl.pathname + cbUrl.search, { redirect: 'manual' });
  assert.equal(cb.status, 302);
  assert.deepEqual(cb.headers.getSetCookie(), []);
  const confirmation = new URL(cb.headers.get('location')!);
  assert.equal(confirmation.pathname, '/login');
  assert.equal(confirmation.searchParams.get('confirm'), 'email');
  const page = await fetch(confirmation);
  assert.ok((await page.text()).includes('Xác nhận email'));
  const body = {
    tokenHash: new URLSearchParams(confirmation.hash.slice(1)).get('token_hash'),
    next: confirmation.searchParams.get('next'),
  };
  const verified = await api('POST', '/api/auth/email-verify', { body });
  assert.equal(verified.status, 200);
  assert.deepEqual(verified.json, { redirectTo: '/trips' });
  const orgCookies = verified.cookies;
  assert.equal(orgCookies.length, 2);
  assert.ok(orgCookies.every((c) => c.includes('HttpOnly') && c.includes('SameSite=Lax')));
  const jar = cookieJar(orgCookies);
  assert.equal((await fetch(APP + verified.json.redirectTo, { headers: { cookie: jar } })).status, 200);
  const again = await api('POST', '/api/auth/email-verify', { body });
  assert.equal(again.status, 400);
  assert.equal(again.json.error.code, 'ERR_AUTH_LINK');

  step('tạo kèo bằng cookie phiên; danh sách kèo; lấy liên kết mời');
  const now = Date.now();
  const tripDate = (days: number) => new Date(now + days * 86_400_000).toISOString().slice(0, 10);
  const windowStart = tripDate(2),
    windowEnd = tripDate(5);
  const created = await api('POST', '/api/trips', {
    cookie: jar,
    key: true,
    body: { name: 'Đà Lạt', displayName: 'An', windowStart, windowEnd },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const tripId = created.json.tripId as string;
  assert.equal((await api('GET', '/api/trips', { cookie: jar })).json.trips.length, 1);
  const tripApi = `/api/trips/${tripId}`;
  const invitePath = tripApi + '/invite';
  const invite = (await api('GET', invitePath, { cookie: jar })).json;
  const locked = await api('PATCH', invitePath, { cookie: jar, body: { enabled: false } });
  assert.equal(locked.json.enabled, false);
  assert.equal((await api('GET', `/api/invites/${invite.token}`)).status, 404);
  assert.equal((await api('PATCH', invitePath, { cookie: jar, body: { enabled: true } })).json.enabled, true);
  const rotated = await api('POST', invitePath + '/rotate', {
    cookie: jar,
    body: { version: invite.inviteVersion },
  });
  assert.equal(rotated.status, 200);
  assert.equal((await api('GET', `/api/invites/${invite.token}`)).status, 404);
  const token = rotated.json.token as string;
  assert.equal((await fetch(`${APP}/invite/${token}`)).status, 200);

  step('thành viên tham gia không cần tài khoản: nhận cookie riêng của kèo và xem được tổng quan');
  const joined = await api('POST', `/api/invites/${token}/join`, {
    key: true,
    body: { displayName: 'Bình', consent: true },
  });
  assert.equal(joined.status, 200, JSON.stringify(joined.json));
  const member = cookieJar(joined.cookies);
  assert.ok(member.startsWith('ck_s_' + tripId + '='));
  assert.equal((await fetch(`${APP}/trips/${tripId}`, { headers: { cookie: member } })).status, 200);
  const views = await Promise.all([0, 1, 2].map(() => api('GET', tripApi, { cookie: member })));
  assert.ok(views.every((view) => view.status === 200 && view.json.role === 'MEMBER'));

  step('UC-05: mở trang khôi phục, cấp phiên mới một lần và tắt thông báo');
  const recovery = await api('POST', `${tripApi}/members/${joined.json.memberId}/recovery-links`, {
    cookie: jar,
    body: {},
  });
  assert.equal(recovery.status, 200);
  const recoveryPage = await fetch(APP + '/recover#' + recovery.json.token);
  assert.equal(recoveryPage.status, 200);
  assert.ok((await recoveryPage.text()).includes('Khôi phục truy cập'));
  assert.equal((await api('GET', tripApi, { cookie: member })).status, 401);
  const redeemed = await api('POST', '/api/recovery/redeem', { body: { token: recovery.json.token } });
  assert.equal(redeemed.status, 200);
  assert.equal(redeemed.json.tripId, tripId);
  const recoveredMember = cookieJar(redeemed.cookies);
  assert.equal((await api('GET', tripApi, { cookie: recoveredMember })).json.me.recoveryNotice, true);
  assert.equal(
    (await api('DELETE', tripApi + '/me/recovery-notice', { cookie: recoveredMember, body: {} })).status,
    200,
  );
  assert.equal((await api('GET', tripApi, { cookie: recoveredMember })).json.me.recoveryNotice, false);
  assert.equal(
    (await api('POST', '/api/recovery/redeem', { body: { token: recovery.json.token } })).json.error.code,
    'ERR_RECOVERY_INVALID',
  );

  step('UC-18: đổi tên kèo và từ chối phiên bản cũ');
  const beforeRename = (await api('GET', tripApi, { cookie: jar })).json.trip.version;
  const renamed = await api('PATCH', tripApi, {
    cookie: jar,
    body: { name: 'Cuối tuần ở Đà Lạt', version: beforeRename },
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.json.name, 'Cuối tuần ở Đà Lạt');
  assert.equal(
    (await api('PATCH', tripApi, { cookie: jar, body: { name: 'Tên từ tab cũ', version: beforeRename } }))
      .json.error.code,
    'ERR_VERSION',
  );

  step('khai ngày rảnh → mở bình chọn → bỏ phiếu → chốt → xác nhận đi');
  const available = await api('PUT', tripApi + '/me/availability', {
    cookie: recoveredMember,
    body: { days: [windowStart], budgetVnd: 600_000 },
  });
  assert.equal(available.status, 200);
  const options = ['Đà Lạt', 'Bảo Lộc'].map((destination) => ({
    title: destination,
    destination,
    startDate: windowStart,
    endDate: windowEnd,
    estCostVnd: 500_000,
  }));
  const voteDeadline = new Date(now + 86_400_000).toISOString();
  const poll = await api('POST', tripApi + '/poll', { cookie: jar, body: { options, voteDeadline } });
  assert.equal(poll.status, 200, JSON.stringify(poll.json));
  const optionId = poll.json.optionIds[0] as string;
  const ballot = await api('PUT', tripApi + '/me/ballot', {
    cookie: recoveredMember,
    body: { optionIds: [optionId], noneOfThem: false },
  });
  assert.equal(ballot.status, 200, JSON.stringify(ballot.json));
  const votingVersion = (await api('GET', tripApi, { cookie: jar })).json.trip.version;
  const cancelPoll = await api('DELETE', tripApi + '/poll', {
    cookie: jar,
    body: { version: votingVersion },
  });
  assert.equal(cancelPoll.json.error.code, 'ERR_HAS_BALLOTS');
  const confirmDeadline = new Date(now + 2 * 86_400_000).toISOString();
  const finalized = await api('POST', tripApi + '/finalize', {
    cookie: jar,
    body: { optionId, confirmDeadline, confirm: ['EARLY'] },
  });
  assert.equal(finalized.json?.status, 'FINALIZED', JSON.stringify(finalized.json));
  const confirmed = await api('PUT', tripApi + '/me/participation', {
    cookie: recoveredMember,
    body: { participation: 'JOINED' },
  });
  assert.equal(confirmed.json?.participation, 'JOINED', JSON.stringify(confirmed.json));
  const newDeadline = new Date(now + 3 * 86_400_000).toISOString();
  const extended = await api('PATCH', tripApi, { cookie: jar, body: { confirmDeadline: newDeadline } });
  assert.equal(extended.json.confirmDeadline, newDeadline);

  step('access token hết hạn → tự làm mới bằng refresh token, cookie xoay vòng');
  access.clear();
  const r = await api('GET', '/api/trips', { cookie: jar });
  assert.equal(r.status, 200);
  assert.equal(r.cookies.length, 2);
  const jar2 = cookieJar(r.cookies);
  assert.equal(
    (await api('GET', '/api/trips', { cookie: jar })).status,
    401,
    'cookie cũ (refresh token đã xoay) không dùng lại được',
  );
  assert.equal((await api('GET', '/api/trips', { cookie: jar2 })).status, 200);

  step('UC-17: hủy kèo rồi xóa tài khoản → gọi dịch vụ xác thực và xóa cookie');
  assert.equal((await api('POST', `/api/trips/${tripId}/cancel`, { cookie: jar2, body: {} })).status, 200);
  const del = await api('DELETE', '/api/account', { cookie: jar2, body: {} });
  assert.equal(del.status, 200, JSON.stringify(del.json));
  assert.equal(deleted, 1);
  assert.ok(del.cookies.every((c) => c.includes('Max-Age=0')));

  step('đăng nhập lại rồi đăng xuất: cookie bị xóa, dịch vụ xác thực được báo, health trả 200');
  await api('POST', '/api/auth/email-link', { body: { email: 'an2@example.com' } });
  const otp = await api('POST', '/api/auth/email-verify', {
    body: { email: 'an2@example.com', code: '012345' },
  });
  assert.equal(otp.status, 200);
  const jar3 = cookieJar(otp.cookies);
  const out = await api('POST', '/api/auth/logout', { cookie: jar3, body: {} });
  assert.equal(out.status, 200);
  assert.equal(signedOut, 1);
  assert.ok(out.cookies.every((c) => c.includes('Max-Age=0')));
  assert.deepEqual((await api('GET', '/api/health')).json, { ok: true });

  step('đường dẫn lạ: 404 JSON chuẩn, có x-request-id');
  const nf = await api('GET', '/api/khong-co');
  assert.equal(nf.status, 404);
  assert.ok(nf.res.headers.get('x-request-id'));
  console.log('SMOKE OK');
}
main()
  .then(
    () => 0,
    (e) => {
      console.error('SMOKE FAIL:', e?.message ?? e, '\n--- nhật ký Next ---\n' + appLog.slice(-1500));
      return 1;
    },
  )
  .then((code) => {
    next?.kill('SIGKILL');
    authServer.close();
    setTimeout(() => process.exit(code), 300);
  });
process.on('exit', () => {
  try {
    next?.kill('SIGKILL');
  } catch {
    /* đã dừng */
  }
});
