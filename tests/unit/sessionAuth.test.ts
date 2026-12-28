import test from 'node:test';
import assert from 'node:assert/strict';
import type { AuthService, VerifiedSession } from '../../src/server/auth/service.ts';
import { sessionAuthProvider } from '../../src/server/http/sessionAuth.ts';

const request = () =>
  new Request('https://example.test/api/trips', { headers: { cookie: 'ck_at=expired; ck_rt=old' } });

function service(refresh: AuthService['refresh']): AuthService {
  return {
    refresh,
    getUser: async () => null,
    sendEmailLink: async () => {},
    verifyEmailToken: async () => null,
    verifyEmailCode: async () => null,
    signOut: async () => {},
    deleteUser: async () => {},
  };
}

test('hai yêu cầu làm mới cùng phiên dùng một lần gọi dịch vụ xác thực', async () => {
  let calls = 0;
  let deliver!: (value: VerifiedSession) => void;
  const pending = new Promise<VerifiedSession>((resolve) => {
    deliver = resolve;
  });
  const auth = sessionAuthProvider(
    service(async () => {
      calls++;
      return pending;
    }),
    true,
  );
  const first = auth.identify(request()),
    second = auth.identify(request());
  await Promise.resolve();
  assert.equal(calls, 1);
  deliver({ userId: 'organizer', accessToken: 'current', refreshToken: 'new', expiresIn: 3600 });
  const [a, b] = await Promise.all([first, second]);
  assert.deepEqual(a, b);
  assert.equal(a?.userId, 'organizer');
  assert.ok(a?.setCookies?.some((c) => c.startsWith('ck_rt=new;') && c.includes('Secure')));
});

test('refresh token cũ bị từ chối mà không xóa cookie vừa cấp ở yêu cầu khác', async () => {
  let calls = 0;
  const auth = sessionAuthProvider(
    service(async () => {
      if (++calls > 1) return null;
      return { userId: 'organizer', accessToken: 'current', refreshToken: 'new', expiresIn: 3600 };
    }),
    true,
  );
  assert.ok((await auth.identify(request()))?.setCookies?.length);
  assert.equal(await auth.identify(request()), undefined);
});
