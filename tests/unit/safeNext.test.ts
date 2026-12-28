import test from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath } from '../../src/server/auth/safeNext.ts';

test('đường dẫn nội bộ hợp lệ được giữ nguyên', () => {
  assert.equal(safeNextPath('/trips/abc'), '/trips/abc');
  assert.equal(safeNextPath('/trips/abc?tab=poll#x'), '/trips/abc?tab=poll#x');
  assert.equal(safeNextPath('/'), '/');
});

test('thiếu hoặc rỗng → đường dẫn mặc định', () => {
  assert.equal(safeNextPath(undefined), '/');
  assert.equal(safeNextPath(null), '/');
  assert.equal(safeNextPath(''), '/');
  assert.equal(safeNextPath(undefined, '/trips'), '/trips');
});

test('mọi cách trỏ ra ngoài tên miền đều bị bỏ (UC-01 nghiệm thu)', () => {
  const evil = [
    '//evil.com',
    '///evil.com',
    '////evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    '\\/evil.com',
    'https://evil.com',
    'http://evil.com/x',
    'javascript:alert(1)',
    'data:text/html,x',
    'evil.com',
    'trips/x',
    '/..//evil.com',
    '/a/../..//evil.com',
    '/%2F/evil.com'.replace('%2F', '\t'),
    '/\n/evil.com',
    '/\r/evil.com',
    '/\u0000/x',
    '/' + 'a'.repeat(400),
  ];
  for (const e of evil) assert.equal(safeNextPath(e), '/', JSON.stringify(e));
});

test('kết quả luôn là đường dẫn bắt đầu bằng đúng một dấu /', () => {
  for (const x of ['/a', '/a/../b', '/./c', '/a//b', '/%2e%2e//evil.com', '/..//evil.com', '/..']) {
    const r = safeNextPath(x);
    assert.ok(r.startsWith('/') && !r.startsWith('//'), `${x} → ${r}`);
  }
});
