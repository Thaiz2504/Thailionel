import test from 'node:test';
import assert from 'node:assert/strict';
import { expenseSchema } from '../../src/shared/schemas/ledger.ts';

const a = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  b = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const body = {
  payerId: a,
  amountVnd: 100,
  description: 'Ăn tối',
  spentOn: '2026-12-09',
  participantIds: [a, b],
};

test('API khoản chi cũ vẫn hợp lệ; phần chia riêng chuẩn hóa UUID và cho phép 0', () => {
  assert.equal(expenseSchema.parse(body).shares, undefined);
  const result = expenseSchema.parse({
    ...body,
    shares: [
      { memberId: a.toUpperCase(), shareVnd: 100 },
      { memberId: b, shareVnd: 0 },
    ],
  });
  assert.equal(result.shares![0]!.memberId, a);
});

test('schema chặn phần chia trùng sau chuẩn hóa, trường thừa và số âm/lẻ', () => {
  for (const shares of [
    [
      { memberId: a, shareVnd: 50 },
      { memberId: a.toUpperCase(), shareVnd: 50 },
    ],
    [{ memberId: a, shareVnd: -1 }],
    [{ memberId: a, shareVnd: 1.5 }],
    [{ memberId: a, shareVnd: 1000000001 }],
    [{ memberId: a, shareVnd: 100, extra: true }],
    [],
  ])
    assert.equal(expenseSchema.safeParse({ ...body, shares }).success, false);
  assert.equal(expenseSchema.safeParse({ ...body, splitMode: 'CUSTOM' }).success, false);
});
