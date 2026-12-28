import test from 'node:test';
import assert from 'node:assert/strict';
import { getAppHandler } from '../../src/server/http/index.ts';

test('cutover: chế độ bảo trì chặn cả đọc/ghi trước khi kết nối DB và không phản chiếu token', async () => {
  const previous = process.env.APP_MAINTENANCE;
  process.env.APP_MAINTENANCE = '1';
  try {
    const handle = getAppHandler();
    for (const method of ['GET', 'POST', 'DELETE']) {
      const r = await handle(new Request('https://app.test/api/trips?token=private-fixture', { method }));
      assert.equal(r.status, 503);
      assert.equal(r.headers.get('retry-after'), '60');
      assert.equal(r.headers.get('cache-control'), 'no-store');
      assert.ok(!(await r.text()).includes('private-fixture'));
    }
  } finally {
    if (previous === undefined) delete process.env.APP_MAINTENANCE;
    else process.env.APP_MAINTENANCE = previous;
  }
});
