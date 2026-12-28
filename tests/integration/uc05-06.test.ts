import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { ctx, pool, clock, uuid, rejects, newTrip, join } from './helpers.ts';
import {
  createRecoveryLink,
  redeemRecoveryLink,
  dismissRecoveryNotice,
} from '../../src/server/application/uc05-recovery.ts';
import { getOverview, listMyTrips } from '../../src/server/application/uc06-overview.ts';
import { joinTrip } from '../../src/server/application/uc04-join.ts';

after(() => pool.end());

test('UC-05 thành viên tự tạo link và chuyển sang trình duyệt khác; link dùng một lần', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const link = await createRecoveryLink(ctx, {
    tripId: t.tripId,
    targetMemberId: bob.memberId,
    cred: { sessionToken: bob.sessionToken! },
  });
  const r = await redeemRecoveryLink(ctx, { token: link.token });
  assert.equal(r.memberId, bob.memberId);
  assert.equal(r.notice, false);
  await getOverview(ctx, t.tripId, { sessionToken: r.sessionToken });
  await getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! }); // tự tạo thì phiên cũ vẫn dùng được
  await rejects(redeemRecoveryLink(ctx, { token: link.token }), 'ERR_RECOVERY_INVALID');
  await rejects(redeemRecoveryLink(ctx, { token: 'khong-co' }), 'ERR_RECOVERY_INVALID');
  const stored = JSON.stringify((await pool.query('select * from recovery_links')).rows);
  assert.ok(!stored.includes(link.token)); // chỉ lưu hash
});

test('TC-08 link khôi phục dùng đồng thời: đúng một lần thành công', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const link = await createRecoveryLink(ctx, {
    tripId: t.tripId,
    targetMemberId: bob.memberId,
    cred: { sessionToken: bob.sessionToken! },
  });
  const rs = await Promise.allSettled(
    [1, 2, 3, 4, 5].map(() => redeemRecoveryLink(ctx, { token: link.token })),
  );
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs)
    if (r.status === 'rejected') assert.equal((r.reason as { code: string }).code, 'ERR_RECOVERY_INVALID');
  assert.equal(
    (await pool.query('select count(*)::int n from member_sessions where member_id = $1', [bob.memberId]))
      .rows[0].n,
    2,
  ); // phiên ban đầu + đúng một phiên mới
});

test('BR-07 link mới thay link cũ; link hết hạn sau 7 ngày', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const cred = { sessionToken: bob.sessionToken! };
  const l1 = await createRecoveryLink(ctx, { tripId: t.tripId, targetMemberId: bob.memberId, cred });
  const l2 = await createRecoveryLink(ctx, { tripId: t.tripId, targetMemberId: bob.memberId, cred });
  await rejects(redeemRecoveryLink(ctx, { token: l1.token }), 'ERR_RECOVERY_INVALID');
  const t0 = clock.t;
  clock.t = new Date(t0.getTime() + 7 * 86_400_000 + 1000);
  await rejects(redeemRecoveryLink(ctx, { token: l2.token }), 'ERR_RECOVERY_INVALID');
  clock.t = t0;
});

test('BR-07 người tổ chức tạo link: thu hồi phiên cũ, đặt thông báo, tắt được qua DELETE recovery-notice', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const link = await createRecoveryLink(ctx, {
    tripId: t.tripId,
    targetMemberId: bob.memberId,
    cred: { userId: t.userId },
  });
  await rejects(getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! }), 'ERR_UNAUTHENTICATED');
  const r = await redeemRecoveryLink(ctx, { token: link.token });
  assert.equal(r.notice, true);
  assert.equal((await getOverview(ctx, t.tripId, { sessionToken: r.sessionToken })).me.recoveryNotice, true);
  await dismissRecoveryNotice(ctx, t.tripId, { sessionToken: r.sessionToken });
  assert.equal((await getOverview(ctx, t.tripId, { sessionToken: r.sessionToken })).me.recoveryNotice, false);
  const meta = (
    await pool.query("select meta from audit_logs where action = 'RECOVERY_LINK_CREATED' and trip_id = $1", [
      t.tripId,
    ])
  ).rows[0].meta;
  assert.equal(meta.byOrganizer, true);
});

test('TC-25 sau khi tạo link khôi phục, phát lại yêu cầu tham gia cũ không cấp được phiên', async () => {
  const t = await newTrip();
  const key = uuid();
  const bob = await joinTrip(ctx, {
    token: t.token,
    idempotencyKey: key,
    body: { displayName: 'Bình', consent: true },
  });
  await createRecoveryLink(ctx, {
    tripId: t.tripId,
    targetMemberId: bob.memberId,
    cred: { userId: t.userId },
  });
  const sessionsBefore = (
    await pool.query('select count(*)::int n from member_sessions where member_id = $1', [bob.memberId])
  ).rows[0].n;
  // khóa đã bị xóa nên bị xử lý như yêu cầu mới: tên còn bị giữ nên không tạo được hồ sơ hay phiên nào
  await rejects(
    joinTrip(ctx, { token: t.token, idempotencyKey: key, body: { displayName: 'Bình', consent: true } }),
    'ERR_NAME_TAKEN',
  );
  assert.equal(
    (await pool.query('select count(*)::int n from member_sessions where member_id = $1', [bob.memberId]))
      .rows[0].n,
    sessionsBefore,
  );
});

test('UC-05 quyền: không có link cho hồ sơ người tổ chức (kể cả do chính họ), người khác không tạo hộ', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const cuc = await join(t.token, 'Cúc');
  const org = (await pool.query('select id from members where trip_id = $1 and is_organizer', [t.tripId]))
    .rows[0].id;
  await rejects(
    createRecoveryLink(ctx, { tripId: t.tripId, targetMemberId: org, cred: { userId: t.userId } }),
    'ERR_FORBIDDEN',
  );
  await rejects(
    createRecoveryLink(ctx, {
      tripId: t.tripId,
      targetMemberId: org,
      cred: { sessionToken: bob.sessionToken! },
    }),
    'ERR_FORBIDDEN',
  );
  await rejects(
    createRecoveryLink(ctx, {
      tripId: t.tripId,
      targetMemberId: bob.memberId,
      cred: { sessionToken: cuc.sessionToken! },
    }),
    'ERR_FORBIDDEN',
  );
  await rejects(
    createRecoveryLink(ctx, { tripId: t.tripId, targetMemberId: uuid(), cred: { userId: t.userId } }),
    'ERR_NOT_FOUND',
  );
  await pool.query('update members set removed_at = now() where id = $1', [cuc.memberId]);
  await rejects(
    createRecoveryLink(ctx, { tripId: t.tripId, targetMemberId: cuc.memberId, cred: { userId: t.userId } }),
    'ERR_NOT_FOUND',
  );
});

test('UC-05 đích bị gỡ sau khi tạo link: dùng link thất bại và không để lại dấu đã dùng', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const link = await createRecoveryLink(ctx, {
    tripId: t.tripId,
    targetMemberId: bob.memberId,
    cred: { sessionToken: bob.sessionToken! },
  });
  await pool.query('update members set removed_at = now() where id = $1', [bob.memberId]);
  await rejects(redeemRecoveryLink(ctx, { token: link.token }), 'ERR_RECOVERY_INVALID');
  assert.equal(
    (await pool.query('select used_at from recovery_links where member_id = $1', [bob.memberId])).rows[0]
      .used_at,
    null,
  );
});

test('TC-09 tổng quan: thành viên thường không nhận ngân sách hay phiếu của người khác, kể cả trường ẩn', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const cuc = await join(t.token, 'Cúc');
  await pool.query('update members set budget_vnd = 7654321 where id = $1', [cuc.memberId]);
  await pool.query('update members set budget_vnd = 1234567 where id = $1', [bob.memberId]);
  const opt = (
    await pool.query(
      "insert into poll_options (trip_id, position, title, destination, start_date, end_date, est_cost_vnd) values ($1,1,'A','X','2026-12-10','2026-12-12',0) returning id",
      [t.tripId],
    )
  ).rows[0].id;
  await pool.query("update trips set status = 'VOTING', vote_deadline = $2 where id = $1", [
    t.tripId,
    new Date(clock.t.getTime() + 86_400_000),
  ]);
  await pool.query('insert into ballots (member_id) values ($1)', [cuc.memberId]);
  await pool.query('insert into ballot_choices values ($1,$2)', [cuc.memberId, opt]);

  const ov = await getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! });
  const json = JSON.stringify(ov);
  assert.ok(!json.includes('7654321'), 'lộ ngân sách người khác');
  assert.ok(json.includes('1234567'), 'ngân sách của chính mình phải có');
  assert.ok(!json.includes(cuc.memberId + '","noneOfThem') && !('voters' in ov));
  assert.equal(ov.tally, null); // Bình chưa bỏ phiếu, chưa hết hạn: chưa thấy số phiếu (BR-12)
  assert.ok(!ov.allowedActions.includes('FINALIZE') && !ov.allowedActions.includes('MANAGE_INVITE'));
  assert.ok(!('recentActivity' in ov));
  assert.ok(ov.allowedActions.includes('VOTE'));

  await pool.query('insert into ballots (member_id, none_of_them) values ($1, true)', [bob.memberId]);
  const after = await getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! });
  assert.deepEqual(after.tally, { perOption: { [opt]: 1 }, none: 1, total: 2 }); // thấy số phiếu sau khi đã gửi
  assert.ok(!('voters' in after));
  assert.ok(after.members.every((member) => !('canRecover' in member)));

  const orgView = await getOverview(ctx, t.tripId, { userId: t.userId });
  assert.equal(orgView.role, 'ORGANIZER');
  assert.ok(JSON.stringify(orgView).includes('7654321'));
  assert.ok('voters' in orgView);
  assert.ok('recentActivity' in orgView);
  assert.ok(orgView.recentActivity!.length > 0);
  assert.ok(
    orgView.recentActivity!.every(
      (item) => Object.keys(item).sort().join(',') === 'action,actorName,createdAt,id',
    ),
  );
  assert.ok(orgView.allowedActions.includes('FINALIZE'));
  assert.equal(orgView.members.find((member) => member.id === bob.memberId)?.canRecover, true);
  assert.equal(orgView.members.find((member) => member.isOrganizer)?.canRecover, false);
  await pool.query('update members set anonymized_at = now() where id = $1', [cuc.memberId]);
  const updated = await getOverview(ctx, t.tripId, { userId: t.userId });
  assert.equal(updated.members.find((member) => member.id === cuc.memberId)?.canRecover, false);
  assert.equal(updated.members.find((member) => member.id === cuc.memberId)?.canRemove, false);
  assert.ok(!orgView.allowedActions.includes('RECOVERY_LINK_SELF'));
  assert.ok(ov.allowedActions.includes('RECOVERY_LINK_SELF'));
});

test('tổng quan tải đồng thời vẫn trả đủ kết quả khi cùng gia hạn phiên thành viên', async () => {
  const trip = await newTrip();
  const guest = await join(trip.token, 'Bình');
  const views = await Promise.all(
    [0, 1, 2].map(() => getOverview(ctx, trip.tripId, { sessionToken: guest.sessionToken! })),
  );
  for (const view of views) {
    assert.equal(view.role, 'MEMBER');
    assert.equal(view.me.id, guest.memberId);
  }
});

test('TC-21 người ngoài kèo: không phiên 401, có danh tính ngoài kèo 404, kèo không tồn tại cũng 404', async () => {
  const a = await newTrip(),
    b = await newTrip();
  const bobB = await join(b.token, 'Bình');
  await rejects(getOverview(ctx, a.tripId, {}), 'ERR_UNAUTHENTICATED');
  await rejects(getOverview(ctx, a.tripId, { userId: b.userId }), 'ERR_NOT_FOUND'); // tổ chức kèo khác
  await rejects(getOverview(ctx, uuid(), { userId: b.userId }), 'ERR_NOT_FOUND');
  await rejects(getOverview(ctx, a.tripId, { sessionToken: bobB.sessionToken! }), 'ERR_UNAUTHENTICATED'); // phiên của kèo khác không dùng được ở đây
  await rejects(getOverview(ctx, a.tripId, { sessionToken: 'rac' }), 'ERR_UNAUTHENTICATED');
});

test('UC-06 phiên hết hạn sau 90 ngày không dùng, dùng thì gia hạn; thu hồi thì mất quyền', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const t0 = clock.t;
  clock.t = new Date(t0.getTime() + 89 * 86_400_000);
  await getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! }); // gia hạn thêm 90 ngày
  clock.t = new Date(t0.getTime() + 178 * 86_400_000);
  await getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! });
  clock.t = new Date(t0.getTime() + 178 * 86_400_000 + 91 * 86_400_000);
  await rejects(getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! }), 'ERR_UNAUTHENTICATED');
  clock.t = t0;
});

test('UC-06 A1: người tổ chức xem danh sách mọi kèo của mình, không thấy kèo người khác', async () => {
  const a = await newTrip('Kèo A'),
    other = await newTrip('Kèo khác');
  const list = await listMyTrips(ctx, a.userId);
  assert.deepEqual(
    list.map((x) => x.name),
    ['Kèo A'],
  );
  assert.ok(!JSON.stringify(list).includes(other.tripId));
});
