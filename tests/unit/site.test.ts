import test from 'node:test';
import assert from 'node:assert/strict';
import { publicSiteOrigin } from '../../src/lib/site.ts';
import robots from '../../src/app/robots.ts';
import sitemap from '../../src/app/sitemap.ts';

test('metadata công khai chỉ dùng origin HTTPS đúng dạng, không dùng localhost hoặc thông tin đăng nhập', () => {
  assert.equal(publicSiteOrigin('https://chotkeo.example'), 'https://chotkeo.example');
  for (const value of [
    '',
    'bad',
    'http://chotkeo.example',
    'https://localhost',
    'https://app.localhost',
    'https://127.0.0.1',
    'https://[::1]',
    'https://user:pass@chotkeo.example',
    'https://chotkeo.example/',
    'https://chotkeo.example/trips',
    'https://chotkeo.example?next=/trips',
  ]) {
    assert.equal(publicSiteOrigin(value), null, value);
  }
});

test('sitemap chỉ công khai trang chủ; robots chặn khu vực tài khoản và không công khai URL cục bộ', () => {
  const original = process.env.APP_ORIGIN;
  try {
    process.env.APP_ORIGIN = 'https://chotkeo.example';
    assert.deepEqual(
      sitemap().map((item) => item.url),
      ['https://chotkeo.example/'],
    );
    const rules = robots().rules;
    assert.ok(!Array.isArray(rules));
    assert.ok(Array.isArray(rules.disallow));
    for (const path of ['/trips', '/account', '/invite/', '/recover', '/login']) {
      assert.ok(rules.disallow.includes(path));
    }
    process.env.APP_ORIGIN = 'http://localhost:3000';
    assert.deepEqual(sitemap(), []);
    assert.deepEqual(robots(), { rules: { userAgent: '*', disallow: '/' } });
  } finally {
    if (original === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = original;
  }
});
