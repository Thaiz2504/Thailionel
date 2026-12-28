import test from 'node:test';
import assert from 'node:assert/strict';
import { supabaseAuthService } from '../../src/server/auth/supabase.ts';
import { AuthServiceError } from '../../src/server/auth/service.ts';

const ANON = 'anon-key-SECRET',
  SERVICE = 'service-key-SECRET',
  UID = '11111111-2222-4333-8444-555555555555';
type Call = { url: string; method: string; headers: Record<string, string>; body: any };
function make(
  respond: (c: Call) => Response | Promise<Response>,
  keys = { anonKey: ANON, serviceRoleKey: SERVICE },
) {
  const calls: Call[] = [];
  const fetchFake = (async (url: string, init: any) => {
    const c: Call = {
      url,
      method: init.method,
      headers: Object.fromEntries(
        Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v as string]),
      ),
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(c);
    return respond(c);
  }) as unknown as typeof fetch;
  return { calls, svc: supabaseAuthService({ url: 'https://x.supabase.co/', ...keys, fetch: fetchFake }) };
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const session = { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: UID } };
const kind = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof AuthServiceError ? e.kind : 'other:' + String(e);
  }
};

test('password login dùng password grant và anon key; mật khẩu sai trả null, lỗi tần suất được phân biệt', async () => {
  const f = make(() => json(200, session));
  assert.equal((await f.svc.signInPassword!('a@b.vn', 'test-password'))?.userId, UID);
  assert.equal(f.calls[0]!.url, 'https://x.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(f.calls[0]!.headers.apikey, ANON);
  assert.deepEqual(f.calls[0]!.body, { email: 'a@b.vn', password: 'test-password' });
  assert.equal(await make(() => json(400, {})).svc.signInPassword!('a@b.vn', 'wrong'), null);
  assert.equal(await kind(make(() => json(429, {})).svc.signInPassword!('a@b.vn', 'wrong')), 'RATE_LIMIT');
});

test('password signup hỗ trợ email confirmation, auto-confirm và tài khoản đã tồn tại', async () => {
  const f = make(() => json(200, { id: UID }));
  assert.equal(
    await f.svc.signUpPassword!('a@b.vn', 'test-password', 'https://app.test/auth/callback'),
    null,
  );
  assert.ok(f.calls[0]!.url.includes('/signup?redirect_to='));
  assert.equal(
    (await make(() => json(200, session)).svc.signUpPassword!('a@b.vn', 'test-password', 'https://app.test/'))
      ?.userId,
    UID,
  );
  assert.equal(
    await make(() => json(422, { code: 'user_already_exists' })).svc.signUpPassword!(
      'a@b.vn',
      'test-password',
      'https://app.test/',
    ),
    null,
  );
  assert.equal(
    await kind(
      make(() => json(422, { code: 'weak_password', msg: 'PRIVATE' })).svc.signUpPassword!(
        'a@b.vn',
        'test-password',
        'https://app.test/',
      ),
    ),
    'PASSWORD_REJECTED',
  );
  assert.equal(
    await kind(make(() => json(200, {})).svc.signUpPassword!('a@b.vn', 'test-password', 'https://app.test/')),
    'FAILED',
  );
});

test('recovery dùng đúng loại token và cập nhật mật khẩu bằng bearer của người dùng', async () => {
  const f = make((c) => json(200, c.url.endsWith('/verify') ? session : {}));
  await f.svc.sendPasswordRecovery!('a@b.vn', 'https://app.test/auth/callback');
  assert.ok(f.calls[0]!.url.includes('/recover?redirect_to='));
  await f.svc.verifyRecoveryToken!('proof');
  assert.deepEqual(f.calls[1]!.body, { type: 'recovery', token_hash: 'proof' });
  await f.svc.updatePassword!('ACCESS', 'test-password');
  assert.equal(f.calls[2]!.method, 'PUT');
  assert.equal(f.calls[2]!.headers.authorization, 'Bearer ACCESS');
  assert.deepEqual(f.calls[2]!.body, { password: 'test-password' });
  assert.ok(!JSON.stringify(f.calls).includes(SERVICE));
  assert.equal(
    await kind(make(() => json(401, {})).svc.updatePassword!('A', 'test-password')),
    'INVALID_CREDENTIALS',
  );
  assert.equal(
    await kind(make(() => json(422, { code: 'same_password' })).svc.updatePassword!('A', 'test-password')),
    'PASSWORD_REJECTED',
  );
});

test('sendEmailLink: đúng địa chỉ, khóa anon, create_user, redirect_to được mã hóa', async () => {
  const { calls, svc } = make(() => json(200, {}));
  await svc.sendEmailLink('a@b.vn', 'https://app.test/auth/callback?next=%2Ftrips');
  const c = calls[0]!;
  assert.equal(c.method, 'POST');
  assert.equal(
    c.url,
    'https://x.supabase.co/auth/v1/otp?redirect_to=' +
      encodeURIComponent('https://app.test/auth/callback?next=%2Ftrips'),
  );
  assert.equal(c.headers.apikey, ANON);
  assert.equal(c.headers.authorization, 'Bearer ' + ANON);
  assert.deepEqual(c.body, { email: 'a@b.vn', create_user: true });
});

test('sendEmailLink: 429 → RATE_LIMIT; 5xx và lỗi mạng → FAILED', async () => {
  assert.equal(
    await kind(make(() => json(429, {})).svc.sendEmailLink('a@b.vn', 'https://app.test/')),
    'RATE_LIMIT',
  );
  assert.equal(
    await kind(make(() => json(500, {})).svc.sendEmailLink('a@b.vn', 'https://app.test/')),
    'FAILED',
  );
  assert.equal(
    await kind(
      make(() => {
        throw new Error('ECONNRESET');
      }).svc.sendEmailLink('a@b.vn', 'https://app.test/'),
    ),
    'FAILED',
  );
});

test('verifyEmailToken: thành công trả phiên; 4xx → null; 5xx → FAILED; sai dạng → FAILED', async () => {
  const ok = make(() => json(200, session));
  assert.deepEqual(await ok.svc.verifyEmailToken('H'), {
    accessToken: 'AT',
    refreshToken: 'RT',
    expiresIn: 3600,
    userId: UID,
  });
  assert.deepEqual(ok.calls[0]!.body, { type: 'email', token_hash: 'H' });
  assert.equal(ok.calls[0]!.url, 'https://x.supabase.co/auth/v1/verify');
  for (const s of [400, 401, 403, 404, 422])
    assert.equal(await make(() => json(s, {})).svc.verifyEmailToken('H'), null, String(s));
  assert.equal(await kind(make(() => json(500, {})).svc.verifyEmailToken('H')), 'FAILED');
  assert.equal(await kind(make(() => json(200, { access_token: 'x' })).svc.verifyEmailToken('H')), 'FAILED');
  assert.equal(
    await kind(
      make(() => json(200, { ...session, user: { id: 'không-phải-uuid' } })).svc.verifyEmailToken('H'),
    ),
    'FAILED',
  );
  assert.equal(
    await kind(make(() => new Response('<html>', { status: 200 })).svc.verifyEmailToken('H')),
    'FAILED',
  );
});

test('getUser: gửi access token làm bearer, khóa anon làm apikey; 401 → null', async () => {
  const { calls, svc } = make(() => json(200, { id: UID }));
  assert.deepEqual(await svc.getUser('ACCESS'), { userId: UID });
  assert.equal(calls[0]!.method, 'GET');
  assert.equal(calls[0]!.headers.authorization, 'Bearer ACCESS');
  assert.equal(calls[0]!.headers.apikey, ANON);
  assert.equal(await make(() => json(401, {})).svc.getUser('x'), null);
  assert.equal(await kind(make(() => json(503, {})).svc.getUser('x')), 'FAILED');
  assert.equal(await kind(make(() => json(200, { id: 7 })).svc.getUser('x')), 'FAILED');
});

test('verifyEmailCode: giữ số 0 ở đầu mã, gửi email và trả đúng trạng thái xác thực', async () => {
  const { calls, svc } = make(() => json(200, session));
  assert.equal((await svc.verifyEmailCode('a@b.vn', '012345'))?.userId, UID);
  assert.equal(calls[0]!.url, 'https://x.supabase.co/auth/v1/verify');
  assert.deepEqual(calls[0]!.body, { type: 'email', email: 'a@b.vn', token: '012345' });
  assert.equal(await make(() => json(403, {})).svc.verifyEmailCode('a@b.vn', '012345'), null);
  assert.equal(await kind(make(() => json(429, {})).svc.verifyEmailCode('a@b.vn', '012345')), 'RATE_LIMIT');
});

test('refresh: đổi refresh token; 4xx → null', async () => {
  const { calls, svc } = make(() => json(200, session));
  assert.equal((await svc.refresh('OLD'))!.userId, UID);
  assert.equal(calls[0]!.url, 'https://x.supabase.co/auth/v1/token?grant_type=refresh_token');
  assert.deepEqual(calls[0]!.body, { refresh_token: 'OLD' });
  assert.equal(await make(() => json(400, {})).svc.refresh('OLD'), null);
  assert.equal(await kind(make(() => json(500, {})).svc.refresh('OLD')), 'FAILED');
});

test('deleteUser: dùng khóa service role; 404 coi như đã xóa; lỗi khác → FAILED; id lạ không gọi mạng', async () => {
  const { calls, svc } = make(() => json(200, {}));
  await svc.deleteUser(UID);
  assert.equal(calls[0]!.method, 'DELETE');
  assert.equal(calls[0]!.url, 'https://x.supabase.co/auth/v1/admin/users/' + UID);
  assert.equal(calls[0]!.headers.apikey, SERVICE);
  assert.equal(calls[0]!.headers.authorization, 'Bearer ' + SERVICE);
  await make(() => json(404, {})).svc.deleteUser(UID);
  assert.equal(await kind(make(() => json(500, {})).svc.deleteUser(UID)), 'FAILED');
  const bad = make(() => json(200, {}));
  assert.equal(await kind(bad.svc.deleteUser('../../users')), 'FAILED');
  assert.equal(bad.calls.length, 0);
});

test('signOut: POST /logout?scope=local với access token làm bearer; lỗi mạng hoặc 401 bị nuốt', async () => {
  const { calls, svc } = make(() => json(204, {}));
  await svc.signOut('ACCESS');
  assert.equal(calls[0]!.method, 'POST');
  assert.equal(calls[0]!.url, 'https://x.supabase.co/auth/v1/logout?scope=local');
  assert.equal(calls[0]!.headers.authorization, 'Bearer ACCESS');
  assert.equal(calls[0]!.headers.apikey, ANON);
  await make(() => json(401, {})).svc.signOut('x');
  await make(() => {
    throw new Error('ECONNRESET');
  }).svc.signOut('x');
});

test('khóa service role không bao giờ gửi cho các cuộc gọi của người dùng; lỗi không chứa khóa hay email', async () => {
  const { calls, svc } = make((c) => json(200, c.url.endsWith('/user') ? { id: UID } : session));
  await svc.sendEmailLink('a@b.vn', 'https://app.test/');
  await svc.verifyEmailToken('H');
  await svc.getUser('A');
  await svc.refresh('R');
  for (const c of calls) assert.ok(!JSON.stringify(c.headers).includes(SERVICE), c.url);
  const fail = make(() => {
    throw new Error(`boom ${ANON} ${SERVICE} a@b.vn`);
  });
  try {
    await fail.svc.sendEmailLink('a@b.vn', 'https://app.test/');
    assert.fail();
  } catch (e) {
    const m = String((e as Error).message) + String((e as Error).stack);
    for (const s of [ANON, SERVICE, 'a@b.vn']) assert.ok(!m.includes(s));
  }
});

test('khóa Supabase dạng mới đi qua apikey; bearer vẫn dành cho phiên người dùng', async () => {
  const publishableKey = 'sb_publishable_fixture';
  const secretKey = 'sb_secret_fixture';
  const { calls, svc } = make((c) => json(200, c.url.endsWith('/user') ? { id: UID } : session), {
    anonKey: publishableKey,
    serviceRoleKey: secretKey,
  });

  await svc.sendEmailLink('a@b.vn', 'https://app.test/');
  await svc.verifyEmailToken('HASH');
  await svc.refresh('REFRESH');
  await svc.getUser('ACCESS');
  await svc.signOut('ACCESS');
  await svc.deleteUser(UID);

  assert.deepEqual(
    calls.map(({ headers }) => [headers.apikey, headers.authorization]),
    [
      [publishableKey, undefined],
      [publishableKey, undefined],
      [publishableKey, undefined],
      [publishableKey, 'Bearer ACCESS'],
      [publishableKey, 'Bearer ACCESS'],
      [secretKey, undefined],
    ],
  );
});
