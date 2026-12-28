import test from 'node:test';
import assert from 'node:assert/strict';
import { clientIp, proxyHops } from '../../src/server/http/client-ip.ts';
import { releaseIssues } from '../../src/server/release.ts';

test('IP lấy từ phía proxy được cấu hình, không tin đầu chuỗi', () => {
  const req = new Request('http://localhost/', {
    headers: { 'x-forwarded-for': 'extra, 192.0.2.2, 192.0.2.3' },
  });
  assert.equal(clientIp(req, 0), 'unknown');
  assert.equal(clientIp(req, 1), '192.0.2.3');
  assert.equal(clientIp(req, 2), '192.0.2.2');
  assert.equal(clientIp(req, 3), 'unknown');
  assert.equal(clientIp(req, 4), 'unknown');
  assert.equal(
    clientIp(new Request('http://localhost/', { headers: { 'x-forwarded-for': 'fe80::1%eth0' } }), 1),
    'unknown',
  );
  assert.throws(() => proxyHops('-1'));
});
test('Kiểm tra cấu hình phát hành không trả bí mật', () => {
  const env = {
    APP_ORIGIN: 'https://travel.example',
    DATABASE_URL: 'postgres://db.example/app?sslmode=require',
    AUTH_PROVIDER: 'neon',
    INVITE_SECRET: 'a'.repeat(40),
    BETTER_AUTH_SECRET: 'b'.repeat(40),
    TRUSTED_PROXY_HOPS: '1',
    AUTH_REQUIRE_EMAIL_VERIFICATION: '0',
    AUTH_EMAIL_PROVIDER: 'gmail',
  };
  const result = releaseIssues(env);
  assert.deepEqual(result.errors, []);
  assert.equal(result.warnings.length, 2);
  const invalid = releaseIssues({
    ...env,
    APP_ORIGIN: 'http://localhost',
    AUTH_REQUIRE_EMAIL_VERIFICATION: '1',
    DATABASE_URL: 'bad',
    INVITE_SECRET: env.BETTER_AUTH_SECRET,
  });
  assert.equal(invalid.errors.length, 4);
  assert.ok(!JSON.stringify(invalid).includes(env.BETTER_AUTH_SECRET));
});
