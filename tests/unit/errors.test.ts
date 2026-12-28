import test from 'node:test';
import assert from 'node:assert/strict';
import { ERRORS, AppError, toErrorResponse } from '../../src/server/errors.ts';

test('25 mã lỗi, mọi mã bắt đầu bằng ERR_ và có HTTP status hợp lệ', () => {
  const entries = Object.entries(ERRORS);
  assert.equal(entries.length, 25);
  for (const [code, status] of entries) {
    assert.match(code, /^ERR_[A-Z_]+$/);
    assert.ok([400, 401, 403, 404, 409, 429, 500, 502].includes(status), code);
  }
});

test('AppError đổi thành phản hồi đúng định dạng', () => {
  const r = toErrorResponse(
    new AppError('ERR_CONFIRM_REQUIRED', 'Cần xác nhận.', { reasons: ['EARLY'] }),
    'req_1',
  );
  assert.equal(r.status, 409);
  assert.deepEqual(r.body, {
    error: {
      code: 'ERR_CONFIRM_REQUIRED',
      message: 'Cần xác nhận.',
      details: { reasons: ['EARLY'] },
      requestId: 'req_1',
    },
  });
});

test('lỗi lạ không lộ nội dung', () => {
  const r = toErrorResponse(new Error('password=abc'), 'req_2');
  assert.equal(r.status, 500);
  assert.equal(r.body.error.code, 'ERR_INTERNAL');
  assert.ok(!JSON.stringify(r.body).includes('password'));
});
