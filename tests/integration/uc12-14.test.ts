import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { setParticipation } from '../../src/server/application/uc11-participation.ts';
import { changeExpense, createExpense, getExpenses } from '../../src/server/application/uc12-expenses.ts';
import { getBalances } from '../../src/server/application/uc13-balances.ts';
import { createSettlement, resolveSettlement } from '../../src/server/application/uc14-settlements.ts';
import { closeTrip } from '../../src/server/application/uc16-close-cancel.ts';
import { anonymizeSelf } from '../../src/server/application/uc17-erase.ts';
import { createRecoveryLink, redeemRecoveryLink } from '../../src/server/application/uc05-recovery.ts';
import { ctx, finalizedTrip, newTrip, orgMemberId, pool, rejects, uuid } from './helpers.ts';

after(() => pool.end());

async function tripWithCosts() {
  const trip = await finalizedTrip(['Bình', 'Cúc', 'Duy']);
  const payerId = await orgMemberId(trip.tripId);
  const [bob, cuc, duy] = trip.members;
  for (const cred of [trip.org, bob!.cred, cuc!.cred]) {
    await setParticipation(ctx, trip.tripId, cred, { participation: 'JOINED' });
  }
  const body = {
    payerId,
    description: 'Tiền ăn',
    amountVnd: 100_000,
    spentOn: '2026-12-02',
    participantIds: [bob!.memberId, cuc!.memberId],
  };
  return { ...trip, bob: bob!, cuc: cuc!, duy: duy!, body };
}

test('UC-12 thêm một lần với cùng khóa, giữ thứ tự chia đồng dư và kiểm tra người tham gia', async () => {
  const f = await tripWithCosts();
  const add = (body: object, key = uuid()) => createExpense(ctx, f.tripId, f.org, body, key);
  const body = { ...f.body, participantIds: [f.cuc.memberId, f.bob.memberId, f.body.payerId] };
  const key = uuid();
  await rejects(add(body, ''), 'ERR_VALIDATION');
  const receipts = await Promise.all([
    add(body, key),
    add({ ...body, participantIds: [...body.participantIds].reverse() }, key),
  ]);
  assert.deepEqual(receipts[0], receipts[1]);
  await rejects(add({ ...body, amountVnd: 1 }, key), 'ERR_IDEMPOTENCY');
  const result = await getExpenses(ctx, f.tripId, f.org);
  assert.equal(result.expenses.length, 1);
  assert.deepEqual(
    result.expenses[0]!.shares.map((s) => s.shareVnd),
    [33_334, 33_333, 33_333],
  );
  assert.equal(result.expenses[0]!.shares[0]!.memberId, f.body.payerId);
  await rejects(add({ ...body, spentOn: '2026-12-03' }), 'ERR_VALIDATION');
  await rejects(add({ ...body, participantIds: [f.duy.memberId] }), 'ERR_VALIDATION');
  await rejects(
    add({ ...body, participantIds: [f.bob.memberId, f.bob.memberId.toUpperCase()] }),
    'ERR_VALIDATION',
  );
  await rejects(createExpense(ctx, f.tripId, f.duy.cred, body, uuid()), 'ERR_FORBIDDEN');
  await setParticipation(ctx, f.tripId, f.duy.cred, { participation: 'WITHDRAWN' });
  const tiny = await add({
    ...body,
    amountVnd: 1,
    participantIds: [f.duy.memberId, f.cuc.memberId, f.bob.memberId],
  });
  const saved = (await getExpenses(ctx, f.tripId, f.org)).expenses.find((e) => e.id === tiny.expenseId)!;
  assert.deepEqual(
    saved.shares.map((s) => s.shareVnd),
    [1, 0, 0],
  );
  assert.ok(saved.shares.every((s) => s.memberId !== f.body.payerId));
});

test('UC-12 một lần sửa thắng khi cùng version; xóa mềm và giữ lịch sử nhật ký', async () => {
  const f = await tripWithCosts();
  const { expenseId } = await createExpense(ctx, f.tripId, f.bob.cred, f.body, uuid());
  const body = { ...f.body, version: 1 };
  await rejects(changeExpense(ctx, f.tripId, f.cuc.cred, expenseId, body, 'update'), 'ERR_FORBIDDEN');
  const edits = await Promise.allSettled(
    [f.org, f.bob.cred].map((cred) => changeExpense(ctx, f.tripId, cred, expenseId, body, 'update')),
  );
  assert.equal(edits.filter((item) => item.status === 'fulfilled').length, 1);
  for (const item of edits) if (item.status === 'rejected') assert.equal(item.reason.code, 'ERR_VERSION');
  await rejects(changeExpense(ctx, f.tripId, f.org, expenseId, { version: 1 }, 'delete'), 'ERR_VERSION');
  await changeExpense(ctx, f.tripId, f.org, expenseId, { version: 2 }, 'delete');
  await rejects(changeExpense(ctx, f.tripId, f.org, expenseId, { version: 3 }, 'delete'), 'ERR_NOT_FOUND');
  assert.deepEqual((await getExpenses(ctx, f.tripId, f.org)).expenses, []);
  assert.equal((await getBalances(ctx, f.tripId, f.bob.cred)).mine.netVnd, 0);
  const history = (
    await pool.query('select action from audit_logs where entity_id = $1 order by id', [expenseId])
  ).rows.map((v) => v.action);
  assert.deepEqual(history, ['EXPENSE_CREATED', 'EXPENSE_UPDATED', 'EXPENSE_DELETED']);
});

test('UC-12 chia riêng: tổng khớp, idempotency không phụ thuộc thứ tự, số dư và sửa giữ phần chia', async () => {
  const f = await tripWithCosts();
  const shares = [
    { memberId: f.bob.memberId, shareVnd: 70000 },
    { memberId: f.cuc.memberId, shareVnd: 30000 },
  ];
  const body = { ...f.body, shares },
    key = uuid();
  const receipt = await createExpense(ctx, f.tripId, f.org, body, key);
  assert.deepEqual(
    await createExpense(
      ctx,
      f.tripId,
      f.org,
      { ...body, participantIds: [...body.participantIds].reverse(), shares: [...shares].reverse() },
      key,
    ),
    receipt,
  );
  const expense = (await getExpenses(ctx, f.tripId, f.org)).expenses.find((e) => e.id === receipt.expenseId)!;
  assert.equal(expense.splitMode, 'CUSTOM');
  assert.equal((await getBalances(ctx, f.tripId, f.bob.cred)).mine.netVnd, -70000);
  await rejects(
    createExpense(
      ctx,
      f.tripId,
      f.org,
      { ...body, shares: [{ ...shares[0]!, shareVnd: 69999 }, shares[1]!] },
      uuid(),
    ),
    'ERR_VALIDATION',
  );
  await rejects(
    createExpense(
      ctx,
      f.tripId,
      f.org,
      { ...body, shares: [{ memberId: f.duy.memberId, shareVnd: 70000 }, shares[1]!] },
      uuid(),
    ),
    'ERR_VALIDATION',
  );
  await changeExpense(
    ctx,
    f.tripId,
    f.org,
    receipt.expenseId,
    { ...body, description: 'Ăn tối', version: 1 },
    'update',
  );
  assert.equal((await getBalances(ctx, f.tripId, f.bob.cred)).mine.netVnd, -70000);
  await anonymizeSelf(ctx, f.tripId, f.bob.cred, { confirm: ['UNSETTLED'] });
  await rejects(
    changeExpense(
      ctx,
      f.tripId,
      f.org,
      receipt.expenseId,
      {
        ...body,
        shares: [
          { ...shares[0]!, shareVnd: 60000 },
          { ...shares[1]!, shareVnd: 40000 },
        ],
        version: 2,
      },
      'update',
    ),
    'ERR_MEMBER_INACTIVE',
  );
  await changeExpense(
    ctx,
    f.tripId,
    f.org,
    receipt.expenseId,
    { ...body, description: 'Ghi chú mới', version: 2 },
    'update',
  );
});

test('BR-18 sửa mô tả giữ nguyên số dư, đổi tiền hoặc xóa có người đã ẩn danh bị từ chối', async () => {
  const f = await tripWithCosts();
  const { expenseId } = await createExpense(ctx, f.tripId, f.org, f.body, uuid());
  await anonymizeSelf(ctx, f.tripId, f.bob.cred, { confirm: ['UNSETTLED'] });
  await changeExpense(
    ctx,
    f.tripId,
    f.org,
    expenseId,
    { ...f.body, description: 'Bữa tối', version: 1 },
    'update',
  );
  await rejects(
    changeExpense(ctx, f.tripId, f.org, expenseId, { ...f.body, amountVnd: 1, version: 2 }, 'update'),
    'ERR_MEMBER_INACTIVE',
  );
  await rejects(
    changeExpense(ctx, f.tripId, f.org, expenseId, { version: 2 }, 'delete'),
    'ERR_MEMBER_INACTIVE',
  );
  const view = await getBalances(ctx, f.tripId, f.org);
  const old = view.balances.find((b) => b.memberId === f.bob.memberId)!;
  assert.equal(old.active, false);
  assert.match(old.displayName, /^Thành viên ẩn danh/);
  assert.ok(view.suggestions.some((s) => s.fromId === old.memberId && !s.active && s.maxRecordableVnd === 0));
});

test('UC-13 tính riêng sổ của người xem, từ chối tổng phần chia sai', async () => {
  const f = await tripWithCosts();
  const { expenseId } = await createExpense(ctx, f.tripId, f.org, f.body, uuid());
  const view = await getBalances(ctx, f.tripId, f.bob.cred);
  assert.deepEqual(view.mine, { netVnd: -50_000, paidVnd: 0, shareVnd: 50_000, sentVnd: 0, receivedVnd: 0 });
  assert.equal(
    view.suggestions.reduce((sum, item) => sum + item.amountVnd, 0),
    100_000,
  );
  assert.equal(
    view.balances.reduce((sum, item) => sum + item.netVnd, 0),
    0,
  );
  await pool.query('update expense_shares set share_vnd = 0 where expense_id = $1', [expenseId]);
  await rejects(getBalances(ctx, f.tripId, f.org), 'ERR_LEDGER_INVARIANT');
});

test('UC-14 vẫn ghi nhận khi đã đóng, hai yêu cầu đồng thời tôn trọng số dư và chỉ một thao tác xử lý thắng', async () => {
  const f = await tripWithCosts();
  const { expenseId } = await createExpense(ctx, f.tripId, f.org, f.body, uuid());
  await closeTrip(ctx, f.tripId, f.org, { confirm: ['UNSETTLED'] });
  await rejects(changeExpense(ctx, f.tripId, f.org, expenseId, { version: 1 }, 'delete'), 'ERR_STATE');
  const amount = { toId: f.body.payerId, amountVnd: 30_000 };
  const requests = await Promise.allSettled(
    [uuid(), uuid()].map((key) => createSettlement(ctx, f.tripId, f.bob.cred, amount, key)),
  );
  const won = requests.filter((r) => r.status === 'fulfilled');
  assert.equal(won.length, 1);
  for (const r of requests) if (r.status === 'rejected') assert.equal(r.reason.code, 'ERR_OVER_BALANCE');
  const { settlementId } = won[0]!.value;
  const pending = await getBalances(ctx, f.tripId, f.bob.cred);
  assert.equal(pending.mine.netVnd, -50_000);
  assert.equal(pending.destinations[0]?.maxVnd, 20_000);
  assert.equal(pending.settlements[0]?.canCancel, true);
  await rejects(resolveSettlement(ctx, f.tripId, f.cuc.cred, settlementId, 'confirm'), 'ERR_FORBIDDEN');
  const race = await Promise.allSettled([
    resolveSettlement(ctx, f.tripId, f.org, settlementId, 'confirm'),
    resolveSettlement(ctx, f.tripId, f.bob.cred, settlementId, 'cancel'),
  ]);
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of race) if (r.status === 'rejected') assert.equal(r.reason.code, 'ERR_STATE');
  const after = await getBalances(ctx, f.tripId, f.bob.cred);
  assert.equal(after.mine.netVnd, after.settlements[0]?.status === 'CONFIRMED' ? -20_000 : -50_000);
  await rejects(resolveSettlement(ctx, f.tripId, f.org, settlementId, 'confirm'), 'ERR_STATE');
});

test('UC-14 xác nhận khoản đã chuyển sau khi số dư đổi và phát lại đúng khi thay phiên', async () => {
  const f = await tripWithCosts();
  const { expenseId } = await createExpense(ctx, f.tripId, f.org, f.body, uuid());
  const amount = { toId: f.body.payerId, amountVnd: 50_000 };
  const key = uuid();
  const receipt = await createSettlement(ctx, f.tripId, f.bob.cred, amount, key);
  const link = await createRecoveryLink(ctx, {
    tripId: f.tripId,
    targetMemberId: f.bob.memberId,
    cred: f.bob.cred,
  });
  const session = await redeemRecoveryLink(ctx, { token: link.token });
  const recovered = { sessionToken: session.sessionToken };
  assert.deepEqual(await createSettlement(ctx, f.tripId, recovered, amount, key), receipt);
  await rejects(
    createSettlement(ctx, f.tripId, recovered, { ...amount, amountVnd: 1 }, key),
    'ERR_IDEMPOTENCY',
  );
  await changeExpense(
    ctx,
    f.tripId,
    f.org,
    expenseId,
    { ...f.body, amountVnd: 20_000, version: 1 },
    'update',
  );
  await resolveSettlement(ctx, f.tripId, f.org, receipt.settlementId, 'confirm');
  const view = await getBalances(ctx, f.tripId, recovered);
  assert.equal(view.mine.netVnd, 40_000);
  assert.equal(view.mine.sentVnd, 50_000);
});

test('UC-12 và UC-14 kiểm tra trạng thái, người nhận không thể là chính mình', async () => {
  const trip = await newTrip();
  const cred = { userId: trip.userId };
  const payerId = await orgMemberId(trip.tripId);
  await rejects(
    createExpense(
      ctx,
      trip.tripId,
      cred,
      { payerId, participantIds: [payerId], amountVnd: 1, description: 'Tiền ăn', spentOn: '2026-12-02' },
      uuid(),
    ),
    'ERR_STATE',
  );
  await rejects(
    createSettlement(ctx, trip.tripId, cred, { toId: uuid(), amountVnd: 1 }, uuid()),
    'ERR_STATE',
  );
  const f = await tripWithCosts();
  await rejects(
    createSettlement(ctx, f.tripId, f.org, { toId: f.body.payerId, amountVnd: 1 }, uuid()),
    'ERR_VALIDATION',
  );
});
