import test from 'node:test';
import assert from 'node:assert/strict';
import { compareOptionWithMe } from '../../src/lib/poll-ui.ts';

const option = { startDate: '2026-12-31', endDate: '2027-01-02', estCostVnd: 1_200_000 };

test('đối chiếu tính cả ngày đầu/cuối qua năm mới và liệt kê ngày thiếu theo thứ tự', () => {
  const me = { availableDays: ['2027-01-01', '2027-01-01', '2027-01-05'], budgetVnd: 1_000_000 };
  const original = structuredClone(me);
  assert.deepEqual(compareOptionWithMe(option, me), {
    totalDays: 3,
    matchingDays: 1,
    missingDays: ['2026-12-31', '2027-01-02'],
    hasAvailability: true,
    budgetDifferenceVnd: 200_000,
  });
  assert.deepEqual(me, original);
});

test('chưa khai lịch và ngân sách khác với đã khai nhưng không trùng ngày', () => {
  const unknown = compareOptionWithMe(option, { availableDays: [], budgetVnd: null });
  assert.equal(unknown.hasAvailability, false);
  assert.equal(unknown.budgetDifferenceVnd, null);
  const mismatch = compareOptionWithMe(option, { availableDays: ['2027-01-03'], budgetVnd: 1_200_000 });
  assert.equal(mismatch.hasAvailability, true);
  assert.equal(mismatch.matchingDays, 0);
  assert.equal(mismatch.missingDays.length, 3);
  assert.equal(mismatch.budgetDifferenceVnd, 0);
});

test('lịch trùng đủ, ngân sách dư và chi phí bằng không', () => {
  const me = { availableDays: ['2027-01-02', '2026-12-31', '2027-01-01'], budgetVnd: 1_500_000 };
  const fit = compareOptionWithMe(option, me);
  assert.equal(fit.matchingDays, 3);
  assert.deepEqual(fit.missingDays, []);
  assert.equal(fit.budgetDifferenceVnd, -300_000);
  assert.equal(compareOptionWithMe({ ...option, estCostVnd: 0 }, me).budgetDifferenceVnd, -1_500_000);
});

test('phương án một ngày và phương án qua ngày nhuận không mất ngày', () => {
  const me = { availableDays: ['2028-02-29'], budgetVnd: null };
  const oneDay = compareOptionWithMe({ startDate: '2028-02-29', endDate: '2028-02-29', estCostVnd: 0 }, me);
  assert.equal(oneDay.totalDays, 1);
  assert.equal(oneDay.matchingDays, 1);
  const leap = compareOptionWithMe({ startDate: '2028-02-28', endDate: '2028-03-01', estCostVnd: 0 }, me);
  assert.equal(leap.totalDays, 3);
  assert.deepEqual(leap.missingDays, ['2028-02-28', '2028-03-01']);
});
