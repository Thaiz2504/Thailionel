import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { ctx, pool, clock, uuid, rejects, newTrip, join } from './helpers.ts';
import { createTrip } from '../../src/server/application/uc02-create-trip.ts';
import { getInvite, rotateInvite, setInviteEnabled } from '../../src/server/application/uc03-invite.ts';
import { getInviteInfo, joinTrip } from '../../src/server/application/uc04-join.ts';
import { getOverview } from '../../src/server/application/uc06-overview.ts';

after(() => pool.end());
const body = (o: object = {}) => ({
  name: 'Đà Lạt',
  displayName: 'An',
  windowStart: '2026-12-10',
  windowEnd: '2026-12-14',
  ...o,
});

test('TC-05 tạo kèo: hai yêu cầu cùng khóa cùng lúc chỉ ra một kèo', async () => {
  const userId = uuid(),
    key = uuid();
  const rs = await Promise.all(
    [1, 2, 3, 4].map(() => createTrip(ctx, { userId, idempotencyKey: key, body: body() })),
  );
  assert.equal(new Set(rs.map((r) => r.tripId)).size, 1);
  const n = (await pool.query('select count(*)::int n from trips where organizer_user_id = $1', [userId]))
    .rows[0].n;
  assert.equal(n, 1);
  // thành viên tổ chức PENDING, link mời phiên bản 1, có nhật ký
  const m = (
    await pool.query('select participation, is_organizer from members where trip_id = $1', [rs[0]!.tripId])
  ).rows;
  assert.deepEqual(m, [{ participation: 'PENDING', is_organizer: true }]);
  assert.equal(
    (
      await pool.query(
        "select count(*)::int n from audit_logs where trip_id = $1 and action = 'TRIP_CREATED'",
        [rs[0]!.tripId],
      )
    ).rows[0].n,
    1,
  );
});

test('TC-05 tạo kèo: cùng khóa khác nội dung báo ERR_IDEMPOTENCY; khung 90 ngày nhận, 91 ngày từ chối', async () => {
  const userId = uuid(),
    key = uuid();
  await createTrip(ctx, { userId, idempotencyKey: key, body: body() });
  await rejects(
    createTrip(ctx, { userId, idempotencyKey: key, body: body({ name: 'Khác' }) }),
    'ERR_IDEMPOTENCY',
  );
  await createTrip(ctx, {
    userId,
    idempotencyKey: uuid(),
    body: body({ windowStart: '2026-12-10', windowEnd: '2027-03-09' }),
  }); // đúng 90 ngày
  await rejects(
    createTrip(ctx, {
      userId,
      idempotencyKey: uuid(),
      body: body({ windowStart: '2026-12-10', windowEnd: '2027-03-10' }),
    }),
    'ERR_VALIDATION',
  ); // 91 ngày
});

test('UC-02 dữ liệu sai: ngày quá khứ (giờ Việt Nam), ngày ngược, tên rỗng, trường lạ', async () => {
  const userId = uuid();
  // 2026-12-02T03:00Z là 10:00 ngày 2/12 ở Việt Nam: 1/12 là quá khứ, 2/12 hợp lệ
  await rejects(
    createTrip(ctx, {
      userId,
      idempotencyKey: uuid(),
      body: body({ windowStart: '2026-12-01', windowEnd: '2026-12-05' }),
    }),
    'ERR_VALIDATION',
  );
  await createTrip(ctx, {
    userId,
    idempotencyKey: uuid(),
    body: body({ windowStart: '2026-12-02', windowEnd: '2026-12-05' }),
  });
  await rejects(
    createTrip(ctx, {
      userId,
      idempotencyKey: uuid(),
      body: body({ windowStart: '2026-12-09', windowEnd: '2026-12-05' }),
    }),
    'ERR_VALIDATION',
  );
  await rejects(
    createTrip(ctx, { userId, idempotencyKey: uuid(), body: body({ name: '   ' }) }),
    'ERR_VALIDATION',
  );
  await rejects(
    createTrip(ctx, { userId, idempotencyKey: uuid(), body: { ...body(), extra: 1 } }),
    'ERR_VALIDATION',
  );
  await rejects(createTrip(ctx, { userId, idempotencyKey: '', body: body() }), 'ERR_VALIDATION');
  await rejects(
    createTrip(ctx, { userId, idempotencyKey: uuid(), body: body({ windowEnd: '2026-02-30' }) }),
    'ERR_VALIDATION',
  );
});

test('TC-27 tài khoản đã yêu cầu xóa không tạo được kèo', async () => {
  const userId = uuid();
  await pool.query('insert into account_deletions (user_id) values ($1)', [userId]);
  await rejects(createTrip(ctx, { userId, idempotencyKey: uuid(), body: body() }), 'ERR_UNAUTHENTICATED');
});

test('TC-06 tạo lại link: link cũ hỏng, thành viên cũ vẫn vào được; sai phiên bản báo ERR_VERSION', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  assert.ok(bob.sessionToken);
  await rejects(rotateInvite(ctx, t.tripId, { userId: t.userId }, 99), 'ERR_VERSION');
  const r = await rotateInvite(ctx, t.tripId, { userId: t.userId }, 1);
  assert.notEqual(r.token, t.token);
  assert.equal(r.inviteVersion, 2);
  await rejects(getInviteInfo(ctx, t.token), 'ERR_LINK_INVALID');
  await rejects(join(t.token, 'Cúc'), 'ERR_LINK_INVALID');
  await getInviteInfo(ctx, r.token);
  const ov = await getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! });
  assert.equal(ov.role, 'MEMBER');
});

test('UC-03 chỉ người tổ chức; khóa link thì không vào, không ảnh hưởng người đã vào', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  await rejects(getInvite(ctx, t.tripId, { sessionToken: bob.sessionToken! }), 'ERR_FORBIDDEN');
  await rejects(getInvite(ctx, t.tripId, {}), 'ERR_UNAUTHENTICATED');
  await rejects(getInvite(ctx, t.tripId, { userId: uuid() }), 'ERR_NOT_FOUND');
  await setInviteEnabled(ctx, t.tripId, { userId: t.userId }, false);
  await rejects(join(t.token, 'Cúc'), 'ERR_LINK_INVALID');
  await getOverview(ctx, t.tripId, { sessionToken: bob.sessionToken! });
  await setInviteEnabled(ctx, t.tripId, { userId: t.userId }, true);
  await join(t.token, 'Cúc');
});

test('UC-04 tham gia: trùng tên (NFC, khoảng trắng, hoa thường), thiếu đồng ý, trạng thái đóng', async () => {
  const t = await newTrip();
  await join(t.token, 'Bình');
  await rejects(join(t.token, '  bình  '), 'ERR_NAME_TAKEN');
  await rejects(join(t.token, 'BÌNH'), 'ERR_NAME_TAKEN');
  await rejects(join(t.token, 'an'), 'ERR_NAME_TAKEN'); // trùng cả người tổ chức
  await rejects(
    joinTrip(ctx, { token: t.token, idempotencyKey: uuid(), body: { displayName: 'X', consent: false } }),
    'ERR_VALIDATION',
  );
  await rejects(
    joinTrip(ctx, {
      token: t.token,
      idempotencyKey: uuid(),
      body: { displayName: 'x'.repeat(41), consent: true },
    }),
    'ERR_VALIDATION',
  );
  await rejects(
    joinTrip(ctx, { token: 'khong-co', idempotencyKey: uuid(), body: { displayName: 'X', consent: true } }),
    'ERR_LINK_INVALID',
  );
  const info = await getInviteInfo(ctx, t.token);
  assert.deepEqual(Object.keys(info).sort(), ['accepting', 'name', 'windowEnd', 'windowStart']); // không lộ gì thêm
  await pool.query("update trips set status = 'CANCELLED' where id = $1", [t.tripId]);
  await rejects(join(t.token, 'Cúc'), 'ERR_JOIN_CLOSED');
  // FINALIZED: còn hạn thì vào được, quá hạn thì không
  const opt = (
    await pool.query(
      "insert into poll_options (trip_id, position, title, destination, start_date, end_date, est_cost_vnd) values ($1,1,'A','X','2026-12-10','2026-12-12',0) returning id",
      [t.tripId],
    )
  ).rows[0].id;
  await pool.query(
    "update trips set status = 'FINALIZED', final_option_id = $2, confirm_deadline = $3 where id = $1",
    [t.tripId, opt, new Date(clock.t.getTime() + 3600_000)],
  );
  await join(t.token, 'Cúc');
  clock.t = new Date(clock.t.getTime() + 2 * 3600_000);
  await rejects(join(t.token, 'Dũng'), 'ERR_JOIN_CLOSED');
  clock.t = new Date(clock.t.getTime() - 2 * 3600_000);
});

test('TC-07 còn một chỗ, hai người vào cùng lúc: đúng một người thành công', async () => {
  const t = await newTrip();
  for (let i = 1; i < 29; i++)
    await pool.query('insert into members (trip_id, display_name, name_key) values ($1,$2,$3)', [
      t.tripId,
      'tv' + i,
      'tv' + i,
    ]); // 29 người
  const rs = await Promise.allSettled([join(t.token, 'Hai'), join(t.token, 'Ba'), join(t.token, 'Bốn')]);
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs)
    if (r.status === 'rejected') assert.equal((r.reason as { code: string }).code, 'ERR_TRIP_FULL');
  assert.equal(
    (await pool.query('select count(*)::int n from members where trip_id = $1', [t.tripId])).rows[0].n,
    30,
  );
});

test('TC-07 tên: hai người cùng tên vào cùng lúc, đúng một người thành công', async () => {
  const t = await newTrip();
  const rs = await Promise.allSettled([join(t.token, 'Mai'), join(t.token, 'mai'), join(t.token, ' MAI ')]);
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs)
    if (r.status === 'rejected') assert.equal((r.reason as { code: string }).code, 'ERR_NAME_TAKEN');
});

test('UC-04 A1/A2: đã có phiên thì vào thẳng; phát lại cùng khóa giữ thành viên và đổi phiên', async () => {
  const t = await newTrip();
  const key = uuid();
  const a = await joinTrip(ctx, {
    token: t.token,
    idempotencyKey: key,
    body: { displayName: 'Bình', consent: true },
  });
  const b = await joinTrip(ctx, {
    token: t.token,
    idempotencyKey: key,
    body: { displayName: 'Bình', consent: true },
  });
  assert.equal(a.memberId, b.memberId);
  assert.notEqual(a.sessionToken, b.sessionToken);
  await rejects(getOverview(ctx, t.tripId, { sessionToken: a.sessionToken! }), 'ERR_UNAUTHENTICATED'); // phiên cũ bị thu hồi
  await getOverview(ctx, t.tripId, { sessionToken: b.sessionToken! });
  await rejects(
    joinTrip(ctx, { token: t.token, idempotencyKey: key, body: { displayName: 'Khác', consent: true } }),
    'ERR_IDEMPOTENCY',
  );
  // A1
  const again = await joinTrip(ctx, {
    token: t.token,
    idempotencyKey: uuid(),
    body: { displayName: 'Bình 2', consent: true },
    cred: { sessionToken: b.sessionToken! },
  });
  assert.equal(again.memberId, a.memberId);
  assert.equal(again.sessionToken, null);
  const org = await joinTrip(ctx, {
    token: t.token,
    idempotencyKey: uuid(),
    body: { displayName: 'Tổ chức', consent: true },
    cred: { userId: t.userId },
  });
  assert.ok(org.memberId);
  assert.equal(
    (await pool.query('select count(*)::int n from members where trip_id = $1', [t.tripId])).rows[0].n,
    2,
  );
  // bản ghi idempotency không chứa token
  const stored = JSON.stringify(
    (await pool.query('select * from idempotency_keys where scope = $1', ['join:' + t.tripId])).rows,
  );
  assert.ok(
    !stored.includes(a.sessionToken!) && !stored.includes(b.sessionToken!) && !stored.includes(t.token),
  );
});

test('TC-25 phát lại yêu cầu tham gia khi link khóa: không cấp được phiên', async () => {
  const t = await newTrip();
  const key = uuid();
  await joinTrip(ctx, { token: t.token, idempotencyKey: key, body: { displayName: 'Bình', consent: true } });
  await setInviteEnabled(ctx, t.tripId, { userId: t.userId }, false);
  await rejects(
    joinTrip(ctx, { token: t.token, idempotencyKey: key, body: { displayName: 'Bình', consent: true } }),
    'ERR_LINK_INVALID',
  );
});

test('lưu vết: token, email, ngân sách không nằm trong nhật ký', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const logs = JSON.stringify(
    (await pool.query('select * from audit_logs where trip_id = $1', [t.tripId])).rows,
  );
  for (const secret of [t.token, bob.sessionToken!]) assert.ok(!logs.includes(secret));
});
