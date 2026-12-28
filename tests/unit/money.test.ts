import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitEqually,
  allocateShares,
  sharesMatchEqual,
  computeBalances,
  suggestTransfers,
  settlementCap,
  type Expense,
  type Settlement,
} from '../../src/server/domain/money.ts';
const P = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: 'm' + String(i).padStart(2, '0'), joinedAt: i }));
test('TC-01 split 100000/3', () =>
  assert.deepEqual(
    splitEqually(100000, P(3)).map((s) => s.shareVnd),
    [33334, 33333, 33333],
  ));
test('TC-02 split 1/3', () =>
  assert.deepEqual(
    splitEqually(1, P(3)).map((s) => s.shareVnd),
    [1, 0, 0],
  ));

test('chia riêng giữ đúng số tiền, cho phép 0 và ổn định khi đảo thứ tự người gửi', () => {
  const custom = [
    { memberId: 'm02', shareVnd: 0 },
    { memberId: 'm00', shareVnd: 70 },
    { memberId: 'm01', shareVnd: 30 },
  ];
  const expected = [
    { memberId: 'm00', shareVnd: 70 },
    { memberId: 'm01', shareVnd: 30 },
    { memberId: 'm02', shareVnd: 0 },
  ];
  assert.deepEqual(allocateShares(100, P(3).reverse(), custom), expected);
  assert.deepEqual(allocateShares(100, P(3), [...custom].reverse()), expected);
  assert.equal(sharesMatchEqual(100, P(3), expected), false);
  assert.equal(sharesMatchEqual(100, P(3), splitEqually(100, P(3))), true);
  assert.deepEqual(allocateShares(1, P(3)), splitEqually(1, P(3)));
});

test('chia riêng từ chối tổng thiếu/thừa, số âm/lẻ, trùng/thiếu/thừa người', () => {
  const base = [
    { memberId: 'm00', shareVnd: 60 },
    { memberId: 'm01', shareVnd: 40 },
  ];
  for (const custom of [
    base.slice(0, 1),
    [...base, { memberId: 'm02', shareVnd: 0 }],
    [base[0]!, base[0]!],
    [{ memberId: 'other', shareVnd: 60 }, base[1]!],
    [{ ...base[0]!, shareVnd: 59 }, base[1]!],
    [{ ...base[0]!, shareVnd: 61 }, base[1]!],
    [
      { ...base[0]!, shareVnd: -1 },
      { ...base[1]!, shareVnd: 101 },
    ],
    [
      { ...base[0]!, shareVnd: 59.5 },
      { ...base[1]!, shareVnd: 40.5 },
    ],
  ])
    assert.throws(() => allocateShares(100, P(2), custom), /INVALID_SHARES/);
});

test('số dư và gợi ý trả tiền dùng phần chia riêng, không tự chia lại', () => {
  const shares = allocateShares(100, P(3), [
    { memberId: 'm00', shareVnd: 10 },
    { memberId: 'm01', shareVnd: 70 },
    { memberId: 'm02', shareVnd: 20 },
  ]);
  const expense = { payerId: 'm00', amountVnd: 100, deleted: false, shares };
  const net = computeBalances(
    P(3).map((p) => p.id),
    [expense],
    [],
  );
  assert.deepEqual([...net.values()], [90, -70, -20]);
  const payments = suggestTransfers(net).map((payment) => ({ ...payment, status: 'CONFIRMED' as const }));
  assert.ok(
    [
      ...computeBalances(
        P(3).map((p) => p.id),
        [expense],
        payments,
      ).values(),
    ].every((amount) => amount === 0),
  );
});
test('split order is stable regardless of input order', () =>
  assert.deepEqual(splitEqually(100, P(3).reverse()), splitEqually(100, P(3))));
test('invalid inputs', () => {
  for (const a of [0, -1, 1.5, 1_000_000_001, NaN]) assert.throws(() => splitEqually(a, P(2)));
  assert.throws(() => splitEqually(5, []));
  assert.throws(() => splitEqually(5, P(31)));
  assert.throws(() => splitEqually(5, [P(1)[0], P(1)[0]]));
});
test('random ledgers: invariants', () => {
  let seed = 7;
  const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let t = 0; t < 20000; t++) {
    const people = P(1 + r(30));
    const ids = people.map((p) => p.id);
    const ex: Expense[] = Array.from({ length: r(12) }, () => {
      const amount = 1 + r(1_000_000_000);
      const who = people.filter(() => r(2));
      const chosen = who.length ? who : [people[0]];
      return {
        payerId: ids[r(ids.length)],
        amountVnd: amount,
        deleted: r(5) === 0,
        shares: splitEqually(amount, chosen),
      };
    });
    const net = computeBalances(ids, ex, []);
    assert.equal(
      [...net.values()].reduce((a, b) => a + b, 0),
      0,
    );
    const tr = suggestTransfers(net);
    const nonzero = [...net.values()].filter((v) => v !== 0).length;
    assert.ok(tr.length <= Math.max(0, nonzero - 1));
    const st: Settlement[] = tr.map((x) => ({ ...x, status: 'CONFIRMED' }));
    assert.ok([...computeBalances(ids, ex, st).values()].every((v) => v === 0));
    assert.deepEqual(suggestTransfers(new Map([...net].reverse())), tr);
  }
});
test('pending does not change balance but lowers cap', () => {
  const ex: Expense[] = [{ payerId: 'm00', amountVnd: 300, deleted: false, shares: splitEqually(300, P(3)) }];
  const pend: Settlement[] = [{ fromId: 'm01', toId: 'm00', amountVnd: 60, status: 'PENDING' }];
  const net = computeBalances(['m00', 'm01', 'm02'], ex, pend);
  assert.equal(net.get('m01'), -100);
  assert.equal(settlementCap(net, pend, 'm01', 'm00'), 40);
  assert.equal(settlementCap(net, pend, 'm00', 'm01'), 0);
});
test('broken ledger throws', () =>
  assert.throws(
    () =>
      computeBalances(
        ['a'],
        [{ payerId: 'a', amountVnd: 10, deleted: false, shares: [{ memberId: 'a', shareVnd: 9 }] }],
        [],
      ),
    /LEDGER_INVARIANT/,
  ));
