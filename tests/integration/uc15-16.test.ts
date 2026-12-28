import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  ctx,
  pool,
  clock,
  uuid,
  rejects,
  newTrip,
  join,
  votingTrip,
  vote,
  finalizedTrip,
  addExpense,
  settle,
  orgMemberId,
} from './helpers.ts';
import { removeMember } from '../../src/server/application/uc15-remove-member.ts';
import { closeTrip, cancelTrip } from '../../src/server/application/uc16-close-cancel.ts';
import { createRecoveryLink, redeemRecoveryLink } from '../../src/server/application/uc05-recovery.ts';
import { joinTrip } from '../../src/server/application/uc04-join.ts';
import { getOverview } from '../../src/server/application/uc06-overview.ts';
import { setAvailability } from '../../src/server/application/uc07-availability.ts';
import { setParticipation } from '../../src/server/application/uc11-participation.ts';

after(() => pool.end());

test('UC-15 gỡ thành viên: mất quyền ngay, link khôi phục chết, tên được trả lại, phiếu và ngày rảnh rời khỏi thống kê', async () => {
  const v = await votingTrip(['Bình', 'Cúc']);
  const [bob, cuc] = v.members as [(typeof v.members)[0], (typeof v.members)[0]];
  await vote(v.tripId, bob.cred, [v.optionIds[0]!]);
  await vote(v.tripId, cuc.cred, [v.optionIds[1]!]);
  const link = await createRecoveryLink(ctx, {
    tripId: v.tripId,
    targetMemberId: bob.memberId,
    cred: bob.cred,
  });
  await vote(v.tripId, v.org, [v.optionIds[2]!]); // BR-12: người tổ chức cũng phải bỏ phiếu mới thấy số phiếu
  assert.equal((await getOverview(ctx, v.tripId, v.org)).tally?.total, 3);
  const r = await removeMember(ctx, v.tripId, v.org, bob.memberId);
  assert.equal(r.removedMemberId, bob.memberId);
  await rejects(getOverview(ctx, v.tripId, bob.cred), 'ERR_UNAUTHENTICATED'); // nghiệm thu
  assert.equal(
    (
      await pool.query(
        'select count(*)::int n from member_sessions where member_id = $1 and revoked_at is null',
        [bob.memberId],
      )
    ).rows[0].n,
    0,
  ); // phiên bị thu hồi thật, không chỉ bị chặn gián tiếp
  await rejects(redeemRecoveryLink(ctx, { token: link.token }), 'ERR_RECOVERY_INVALID');
  const ov = await getOverview(ctx, v.tripId, v.org);
  assert.equal(ov.tally?.total, 2); // phiếu của Bình không còn được đếm (còn Cúc và người tổ chức)
  assert.ok(!ov.members.some((m) => m.id === bob.memberId));
  const j = await join(v.token, 'Bình'); // tên được trả lại, vào lại như người mới
  assert.notEqual(j.memberId, bob.memberId);
  assert.ok(
    (await pool.query('select removed_at from members where id = $1', [bob.memberId])).rows[0].removed_at,
  );
  assert.equal(
    (
      await pool.query(
        "select count(*)::int n from audit_logs where trip_id = $1 and action = 'MEMBER_REMOVED'",
        [v.tripId],
      )
    ).rows[0].n,
    1,
  );
});

test('BR-24 sau khi gỡ, phát lại yêu cầu tham gia cũ tạo thành viên mới chứ không hồi sinh hồ sơ đã gỡ', async () => {
  const t = await newTrip();
  const key = uuid();
  const a = await joinTrip(ctx, {
    token: t.token,
    idempotencyKey: key,
    body: { displayName: 'Bình', consent: true },
  });
  await removeMember(ctx, t.tripId, { userId: t.userId }, a.memberId);
  const b = await joinTrip(ctx, {
    token: t.token,
    idempotencyKey: key,
    body: { displayName: 'Bình', consent: true },
  });
  assert.notEqual(b.memberId, a.memberId);
  await rejects(getOverview(ctx, t.tripId, { sessionToken: a.sessionToken! }), 'ERR_UNAUTHENTICATED');
  await getOverview(ctx, t.tripId, { sessionToken: b.sessionToken! });
});

test('UC-15 quyền và đích: chỉ người tổ chức; không tự gỡ; đích lạ, đã gỡ, của kèo khác đều 404', async () => {
  const t = await newTrip(),
    other = await newTrip();
  const bob = await join(t.token, 'Bình'),
    cuc = await join(t.token, 'Cúc'),
    otherBob = await join(other.token, 'Khác');
  const org = { userId: t.userId };
  await rejects(
    removeMember(ctx, t.tripId, { sessionToken: bob.sessionToken! }, cuc.memberId),
    'ERR_FORBIDDEN',
  );
  await rejects(removeMember(ctx, t.tripId, {}, cuc.memberId), 'ERR_UNAUTHENTICATED');
  await rejects(removeMember(ctx, t.tripId, { userId: other.userId }, cuc.memberId), 'ERR_NOT_FOUND');
  await rejects(removeMember(ctx, t.tripId, org, await orgMemberId(t.tripId)), 'ERR_FORBIDDEN'); // E1
  await rejects(removeMember(ctx, t.tripId, org, uuid()), 'ERR_NOT_FOUND');
  await rejects(removeMember(ctx, t.tripId, org, otherBob.memberId), 'ERR_NOT_FOUND'); // thành viên của kèo khác
  await removeMember(ctx, t.tripId, org, cuc.memberId);
  await rejects(removeMember(ctx, t.tripId, org, cuc.memberId), 'ERR_NOT_FOUND'); // đã gỡ
  assert.equal(
    (await pool.query('select removed_at from members where id = $1', [otherBob.memberId])).rows[0]
      .removed_at,
    null,
  );
});

test('UC-15 E2 còn số dư hoặc khoản PENDING thì không gỡ; cân bằng xong thì gỡ được', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình'),
    cuc = await join(t.token, 'Cúc');
  const org = { userId: t.userId },
    orgId = await orgMemberId(t.tripId);
  await addExpense(t.tripId, orgId, { [orgId]: 30_000, [bob.memberId]: 30_000, [cuc.memberId]: 30_000 }); // Bình, Cúc mỗi người nợ 30.000
  await rejects(removeMember(ctx, t.tripId, org, bob.memberId), 'ERR_HAS_BALANCE'); // người nợ
  const pid = await settle(t.tripId, bob.memberId, orgId, 30_000); // đang chờ xác nhận
  await rejects(removeMember(ctx, t.tripId, org, bob.memberId), 'ERR_HAS_BALANCE');
  await pool.query("update settlements set status = 'CONFIRMED' where id = $1", [pid]); // đã trả xong: số dư Bình về 0
  await removeMember(ctx, t.tripId, org, bob.memberId);
  // Cúc còn nợ, nhưng người được nhận (An) cũng không bị coi là "đang nợ": chỉ chặn việc gỡ người có số dư khác 0
  await rejects(removeMember(ctx, t.tripId, org, cuc.memberId), 'ERR_HAS_BALANCE');
  // số dư bằng 0 nhưng còn PENDING vẫn bị chặn
  const t2 = await newTrip();
  const dung = await join(t2.token, 'Dũng');
  const o2 = await orgMemberId(t2.tripId);
  await settle(t2.tripId, dung.memberId, o2, 5_000);
  await rejects(removeMember(ctx, t2.tripId, { userId: t2.userId }, dung.memberId), 'ERR_HAS_BALANCE');
});

test('UC-15 hoạt động ở mọi trạng thái kể cả CLOSED; lịch sử tiền còn nguyên sau khi gỡ', async () => {
  const f = await finalizedTrip(['Bình', 'Cúc']);
  const [bob, cuc] = f.members as [(typeof f.members)[0], (typeof f.members)[0]];
  const orgId = await orgMemberId(f.tripId);
  await addExpense(f.tripId, orgId, { [orgId]: 20_000, [cuc.memberId]: 20_000 });
  await settle(f.tripId, cuc.memberId, orgId, 20_000, 'CONFIRMED');
  await closeTrip(ctx, f.tripId, f.org);
  const orgView = await getOverview(ctx, f.tripId, f.org);
  assert.ok(orgView.allowedActions.includes('REMOVE_MEMBER'));
  assert.ok(!orgView.allowedActions.includes('MANAGE_INVITE'));
  assert.equal(orgView.members.find((member) => member.id === bob.memberId)?.canRemove, true);
  assert.equal(orgView.members.find((member) => member.id === orgId)?.canRemove, false);
  const memberView = await getOverview(ctx, f.tripId, bob.cred);
  assert.ok(!memberView.allowedActions.includes('REMOVE_MEMBER'));
  assert.ok(memberView.members.every((member) => !('canRemove' in member)));
  await removeMember(ctx, f.tripId, f.org, bob.memberId); // sau CLOSED vẫn gỡ được
  await removeMember(ctx, f.tripId, f.org, cuc.memberId); // số dư Cúc đã về 0 nhờ khoản đã xác nhận
  assert.equal(
    (await pool.query('select count(*)::int n from expense_shares where member_id = $1', [cuc.memberId]))
      .rows[0].n,
    1,
  ); // lịch sử còn
  assert.equal(
    (
      await pool.query(
        "select count(*)::int n from settlements where trip_id = $1 and status = 'CONFIRMED'",
        [f.tripId],
      )
    ).rows[0].n,
    1,
  );
});

test('UC-15 hai lệnh gỡ cùng lúc: một thành công, một 404', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const rs = await Promise.allSettled(
    [1, 2, 3].map(() => removeMember(ctx, t.tripId, { userId: t.userId }, bob.memberId)),
  );
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs)
    if (r.status === 'rejected') assert.equal((r.reason as { code: string }).code, 'ERR_NOT_FOUND');
});

test('UC-16 đóng từ FINALIZED; đóng từ trạng thái khác báo ERR_STATE; chỉ người tổ chức', async () => {
  const v = await votingTrip(['Bình']);
  await rejects(closeTrip(ctx, v.tripId, v.org), 'ERR_STATE'); // đang VOTING
  await vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]);
  const f = v;
  const { finalize } = await import('./helpers.ts');
  await finalize(f.tripId, f.org, f.optionIds[0]!, { confirm: ['EARLY'] });
  await rejects(closeTrip(ctx, f.tripId, f.members[0]!.cred), 'ERR_FORBIDDEN');
  await rejects(closeTrip(ctx, f.tripId, {}), 'ERR_UNAUTHENTICATED');
  const r = await closeTrip(ctx, f.tripId, f.org);
  assert.equal(r.status, 'CLOSED');
  await rejects(closeTrip(ctx, f.tripId, f.org), 'ERR_STATE');
  await rejects(cancelTrip(ctx, f.tripId, f.org), 'ERR_STATE'); // không hủy được kèo đã đóng
  assert.equal(
    (
      await pool.query(
        "select count(*)::int n from audit_logs where trip_id = $1 and action = 'TRIP_CLOSED'",
        [f.tripId],
      )
    ).rows[0].n,
    1,
  );
});

test('UC-16 hủy từ COLLECTING, VOTING, FINALIZED; không hủy lần hai', async () => {
  const a = await newTrip();
  assert.equal((await cancelTrip(ctx, a.tripId, { userId: a.userId })).status, 'CANCELLED');
  await rejects(cancelTrip(ctx, a.tripId, { userId: a.userId }), 'ERR_STATE');
  const b = await votingTrip();
  assert.equal((await cancelTrip(ctx, b.tripId, b.org)).status, 'CANCELLED');
  const c = await finalizedTrip();
  assert.equal((await cancelTrip(ctx, c.tripId, c.org)).status, 'CANCELLED');
  await rejects(closeTrip(ctx, c.tripId, c.org), 'ERR_STATE');
});

test('UC-16 còn số dư hoặc PENDING thì cần cờ UNSETTLED; cờ lạ bị từ chối; nhật ký ghi lại', async () => {
  const f = await finalizedTrip(['Bình', 'Cúc']);
  const bob = f.members[0]!,
    orgId = await orgMemberId(f.tripId);
  await addExpense(f.tripId, orgId, { [orgId]: 10_000, [bob.memberId]: 10_000 });
  let err: { code: string; details?: { reasons: string[] } } | undefined;
  try {
    await closeTrip(ctx, f.tripId, f.org);
  } catch (e) {
    err = e as typeof err;
  }
  assert.equal(err?.code, 'ERR_CONFIRM_REQUIRED');
  assert.deepEqual(err?.details?.reasons, ['UNSETTLED']);
  assert.equal(
    (await pool.query('select status from trips where id = $1', [f.tripId])).rows[0].status,
    'FINALIZED',
  );
  await rejects(closeTrip(ctx, f.tripId, f.org, { confirm: ['LUNG_TUNG'] }), 'ERR_VALIDATION');
  await rejects(closeTrip(ctx, f.tripId, f.org, { confirm: [], x: 1 }), 'ERR_VALIDATION');
  assert.equal((await closeTrip(ctx, f.tripId, f.org, { confirm: ['UNSETTLED'] })).status, 'CLOSED');
  const meta = (
    await pool.query("select meta from audit_logs where trip_id = $1 and action = 'TRIP_CLOSED'", [f.tripId])
  ).rows[0].meta;
  assert.equal(meta.unsettled, true);
  // chỉ có PENDING (số dư bằng 0) cũng phải xác nhận
  const g = await finalizedTrip(['Dũng']);
  await settle(g.tripId, g.members[0]!.memberId, await orgMemberId(g.tripId), 1_000);
  await rejects(cancelTrip(ctx, g.tripId, g.org), 'ERR_CONFIRM_REQUIRED');
  await cancelTrip(ctx, g.tripId, g.org, { confirm: ['UNSETTLED'] });
});

test('UC-16 sau CLOSED: không nhận thêm người, không sửa ngày rảnh hay tham gia; người cũ vẫn xem được', async () => {
  const f = await finalizedTrip(['Bình']);
  const bob = f.members[0]!;
  await closeTrip(ctx, f.tripId, f.org);
  await rejects(join(f.token, 'Mới'), 'ERR_JOIN_CLOSED');
  await rejects(setAvailability(ctx, f.tripId, bob.cred, { days: [], budgetVnd: null }), 'ERR_STATE');
  await rejects(setParticipation(ctx, f.tripId, bob.cred, { participation: 'JOINED' }), 'ERR_STATE');
  assert.equal((await getOverview(ctx, f.tripId, bob.cred)).trip.status, 'CLOSED');
});

test('UC-16 đóng và hủy cùng lúc: đúng một lệnh thắng', async () => {
  const f = await finalizedTrip(['Bình']);
  const rs = await Promise.allSettled([closeTrip(ctx, f.tripId, f.org), cancelTrip(ctx, f.tripId, f.org)]);
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs)
    if (r.status === 'rejected') assert.equal((r.reason as { code: string }).code, 'ERR_STATE');
});
