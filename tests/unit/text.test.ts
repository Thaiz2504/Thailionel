import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstant } from '../../src/server/domain/text.ts';
import { AppError } from '../../src/server/errors.ts';

test('hạn chấp nhận ngày nhuận và giữ đúng thời điểm khi chuyển múi giờ', () => {
  assert.equal(
    parseInstant('2028-02-29T00:15+07:00', 'voteDeadline').toISOString(),
    '2028-02-28T17:15:00.000Z',
  );
  assert.equal(
    parseInstant('2028-02-29T23:59:59.500Z', 'confirmDeadline').toISOString(),
    '2028-02-29T23:59:59.500Z',
  );
});

test('hạn từ chối ngày hoặc giờ sai và yêu cầu múi giờ tường minh', () => {
  for (const date of [
    '2027-02-29T14:00+07:00',
    '2028-04-31T14:00Z',
    '2028-02-29T24:00Z',
    '2028-02-29T14:60Z',
    '2028-02-29T14:00',
    '2028-02-29T14:00+24:00',
  ]) {
    assert.throws(
      () => parseInstant(date, 'voteDeadline'),
      (err) =>
        err instanceof AppError && err.code === 'ERR_VALIDATION' && err.details?.field === 'voteDeadline',
      date,
    );
  }
});
