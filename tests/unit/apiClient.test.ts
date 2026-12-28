import test from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError, get, post, newIdempotencyKey } from '../../src/lib/api.ts';

type Seen = { url: string; init: RequestInit };
const fakeFetch = (res: Response | Error, seen: Seen[] = []) =>
  (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    if (res instanceof Error) throw res;
    return res.clone();
  }) as unknown as typeof fetch;
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

test('thành công: trả JSON, gắn content-type và Idempotency-Key khi có, gửi cookie cùng nguồn', async () => {
  const seen: Seen[] = [];
  const r = await post<{ tripId: string }>(
    '/api/trips',
    { name: 'x' },
    { idempotencyKey: 'k1', fetch: fakeFetch(json(201, { tripId: 't1' }), seen) },
  );
  assert.deepEqual(r, { tripId: 't1' });
  const h = seen[0]!.init.headers as Record<string, string>;
  assert.equal(h['idempotency-key'], 'k1');
  assert.equal(h['content-type'], 'application/json');
  assert.equal(seen[0]!.init.credentials, 'same-origin');
  assert.equal(seen[0]!.init.body, '{"name":"x"}');
});

test('GET không gắn content-type và không có thân', async () => {
  const seen: Seen[] = [];
  await get('/api/trips', { fetch: fakeFetch(json(200, { trips: [] }), seen) });
  assert.equal((seen[0]!.init.headers as Record<string, string>)['content-type'], undefined);
  assert.equal(seen[0]!.init.body, undefined);
});

test('lỗi API thành ApiError với code, status, details, requestId; retryAfterSec đọc từ details', async () => {
  const body = {
    error: {
      code: 'ERR_RATE_LIMIT',
      message: 'Chậm lại.',
      details: { retryAfterSec: 42 },
      requestId: 'req_9',
    },
  };
  try {
    await get('/x', { fetch: fakeFetch(json(429, body)) });
    assert.fail();
  } catch (e) {
    assert.ok(e instanceof ApiError);
    assert.equal(e.status, 429);
    assert.equal(e.code, 'ERR_RATE_LIMIT');
    assert.equal(e.requestId, 'req_9');
    assert.equal(e.retryAfterSec, 42);
    assert.equal(e.message, 'Chậm lại.');
  }
});

test('phản hồi lỗi không phải JSON chuẩn (proxy trả HTML): vẫn là ApiError ERR_INTERNAL, lấy x-request-id nếu có', async () => {
  try {
    await get('/x', {
      fetch: fakeFetch(
        new Response('<html>502</html>', { status: 502, headers: { 'x-request-id': 'req_h' } }),
      ),
    });
    assert.fail();
  } catch (e) {
    assert.ok(e instanceof ApiError);
    assert.equal(e.status, 502);
    assert.equal(e.code, 'ERR_INTERNAL');
    assert.equal(e.requestId, 'req_h');
    assert.ok(e.message.length > 0);
  }
});

test('mất mạng → ERR_NETWORK; hủy chủ động (AbortError) thì ném nguyên, không bị coi là lỗi mạng', async () => {
  try {
    await get('/x', { fetch: fakeFetch(new TypeError('Failed to fetch')) });
    assert.fail();
  } catch (e) {
    assert.ok(e instanceof ApiError);
    assert.equal(e.code, 'ERR_NETWORK');
    assert.equal(e.status, 0);
  }
  await assert.rejects(
    get('/x', { fetch: fakeFetch(new DOMException('aborted', 'AbortError')) }),
    (e: Error) => e.name === 'AbortError',
  );
});

test('thân phản hồi rỗng khi thành công không làm hỏng; khóa idempotency là UUID mới mỗi lần', async () => {
  assert.equal(
    await api('DELETE', '/x', { fetch: fakeFetch(new Response(null, { status: 200 })) }),
    undefined,
  );
  const a = newIdempotencyKey(),
    b = newIdempotencyKey();
  assert.match(a, /^[0-9a-f-]{36}$/);
  assert.notEqual(a, b);
});

test('mất kết nối khi đang đọc thân phản hồi vẫn trả ApiError mạng', async () => {
  const fetchBrokenBody = (async () =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.error(new TypeError('connection reset'));
        },
      }),
    )) as typeof fetch;
  await assert.rejects(
    get('/x', { fetch: fetchBrokenBody }),
    (e: unknown) => e instanceof ApiError && e.code === 'ERR_NETWORK',
  );
});

test('HTTP thành công nhưng JSON hỏng phải báo lỗi và giữ request id', async () => {
  await assert.rejects(
    get('/x', {
      fetch: fakeFetch(
        new Response('<html>Proxy</html>', { status: 200, headers: { 'x-request-id': 'req_bad' } }),
      ),
    }),
    (e: unknown) => e instanceof ApiError && e.code === 'ERR_INTERNAL' && e.requestId === 'req_bad',
  );
});

test('yêu cầu bị treo được giới hạn thời gian, không nhầm với hủy chủ động', async () => {
  const waitsForAbort = (async (_path: unknown, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal!.addEventListener('abort', () => reject(init.signal!.reason), { once: true });
    })) as typeof fetch;
  await assert.rejects(
    get('/x', { fetch: waitsForAbort, timeoutMs: 15 }),
    (e: unknown) => e instanceof ApiError && e.code === 'ERR_NETWORK',
  );
  const controller = new AbortController();
  const pending = get('/x', { fetch: waitsForAbort, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, (e: unknown) => e instanceof DOMException && e.name === 'AbortError');
});
