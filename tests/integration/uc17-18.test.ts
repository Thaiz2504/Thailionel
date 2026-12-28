import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  ctx as baseCtx,
  pool,
  clock,
  uuid,
  rejects,
  newTrip,
  join,
  votingTrip,
  vote,
  finalize,
  finalizedTrip,
  addExpense,
  settle,
  orgMemberId,
  iso,
  D,
  H,
  opt,
} from './helpers.ts';
import { anonymizeSelf, deleteAccount } from '../../src/server/application/uc17-erase.ts';
import {
  renameTrip,
  extendVoteDeadline,
  extendConfirmDeadline,
  cancelPoll,
} from '../../src/server/application/uc18-adjust.ts';
import { createTrip } from '../../src/server/application/uc02-create-trip.ts';
import { cancelTrip, closeTrip } from '../../src/server/application/uc16-close-cancel.ts';
import { createRecoveryLink } from '../../src/server/application/uc05-recovery.ts';
import { getOverview } from '../../src/server/application/uc06-overview.ts';
import { setAvailability } from '../../src/server/application/uc07-availability.ts';
import { openPoll } from '../../src/server/application/uc08-open-poll.ts';
import { setParticipation } from '../../src/server/application/uc11-participation.ts';
import { joinTrip } from '../../src/server/application/uc04-join.ts';
import { loadLedger } from '../../src/server/repositories/ledger.ts';

after(() => pool.end());
const ctx = baseCtx;
const shift = (ms: number) => {
  clock.t = new Date(clock.t.getTime() + ms);
};
const code = (r: PromiseSettledResult<unknown>) =>
  r.status === 'rejected' ? (r.reason as { code: string }).code : 'OK';

// Quét mọi bảng trong lược đồ public để tìm một chuỗi (nghiệm thu UC-17: không còn tên cũ).
async function findEverywhere(needle: string): Promise<string[]> {
  const tables = (
    await pool.query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    )
  ).rows.map((r) => r.table_name as string);
  const hits: string[] = [];
  for (const t of tables) {
    const n = (
      await pool.query(`select count(*)::int n from "${t}" x where x::text ilike $1`, ['%' + needle + '%'])
    ).rows[0].n;
    if (n > 0) hits.push(`${t}:${n}`);
  }
  return hits;
}

test('UC-17 ẩn danh: không còn tên cũ ở bất kỳ bảng nào, dữ liệu cá nhân bị xóa, mất quyền, tên được trả lại', async () => {
  const NAME = 'Nguyễn Zyxwv Quynh';
  const f = await finalizedTrip([NAME, 'Cúc']);
  const me = f.members[0]!;
  await setAvailability(ctx, f.tripId, me.cred, { days: [], budgetVnd: 4_242_424 }).catch(() => {}); // đã chốt nên bị từ chối; dữ liệu sẽ được dựng trực tiếp bên dưới
  await pool.query('update members set budget_vnd = 4242424 where id = $1', [me.memberId]);
  await pool.query("insert into availability (member_id, day) values ($1, '2026-12-11')", [me.memberId]);
  await setParticipation(ctx, f.tripId, me.cred, { participation: 'JOINED' });
  await createRecoveryLink(ctx, { tripId: f.tripId, targetMemberId: me.memberId, cred: me.cred });
  await pool.query(
    "insert into audit_logs (trip_id, actor_member_id, action, entity_type, entity_id, meta) values ($1::uuid,$2::uuid,'TEST','member',($2::uuid)::text,$3::jsonb)",
    [f.tripId, me.memberId, JSON.stringify({ displayName: NAME, byOrganizer: false })],
  );
  assert.ok((await findEverywhere(NAME)).length > 0, 'điều kiện đầu: tên phải đang tồn tại');

  assert.deepEqual(await anonymizeSelf(ctx, f.tripId, me.cred), { done: true });
  assert.deepEqual(await findEverywhere('Zyxwv'), []); // tìm mảnh tên: không còn ở đâu, kể cả name_key và nhật ký
  const m = (await pool.query('select * from members where id = $1', [me.memberId])).rows[0];
  assert.equal(m.display_name, 'Thành viên ẩn danh 1');
  assert.equal(m.user_id, null);
  assert.equal(m.budget_vnd, null);
  assert.equal(m.participation, 'WITHDRAWN');
  assert.ok(m.anonymized_at);
  assert.equal(m.anon_no, 1);
  assert.ok(!m.name_key.includes('nguyễn'));
  for (const t of ['availability', 'ballots', 'member_sessions', 'recovery_links'])
    assert.equal(
      (await pool.query(`select count(*)::int n from ${t} where member_id = $1`, [me.memberId])).rows[0].n,
      0,
      t,
    );
  assert.equal(
    (await pool.query("select meta from audit_logs where action = 'TEST' and trip_id = $1", [f.tripId]))
      .rows[0].meta.byOrganizer,
    false,
  ); // các khóa khác giữ nguyên
  await rejects(getOverview(ctx, f.tripId, me.cred), 'ERR_UNAUTHENTICATED');
  const c0 = await pool.connect(); // phải trả kết nối, nếu không pool.end() ở cuối sẽ treo
  try {
    assert.equal((await loadLedger(c0, f.tripId)).open, false);
  } finally {
    c0.release();
  } // tổng số dư vẫn bằng 0
  await join(f.token, NAME); // tên cũ dùng lại được
  const ov = await getOverview(ctx, f.tripId, f.org);
  assert.ok(ov.members.some((x) => x.displayName === 'Thành viên ẩn danh 1'));
});

test('UC-17 số thứ tự ẩn danh tăng dần và không trùng; ẩn danh không đặt WITHDRAWN khi kèo chưa FINALIZED', async () => {
  const t = await newTrip();
  const a = await join(t.token, 'Một'),
    b = await join(t.token, 'Hai');
  await anonymizeSelf(ctx, t.tripId, { sessionToken: a.sessionToken! });
  await anonymizeSelf(ctx, t.tripId, { sessionToken: b.sessionToken! });
  const rows = (
    await pool.query(
      'select display_name, participation, name_key from members where id = any($1) order by anon_no',
      [[a.memberId, b.memberId]],
    )
  ).rows;
  assert.deepEqual(
    rows.map((r) => r.display_name),
    ['Thành viên ẩn danh 1', 'Thành viên ẩn danh 2'],
  );
  assert.deepEqual(
    rows.map((r) => r.participation),
    ['PENDING', 'PENDING'],
  );
  assert.notEqual(rows[0].name_key, rows[1].name_key);
});

test('UC-17 người tổ chức không dùng nhánh ẩn danh (E3); không đăng nhập 401', async () => {
  const t = await newTrip();
  await rejects(anonymizeSelf(ctx, t.tripId, { userId: t.userId }), 'ERR_FORBIDDEN');
  await rejects(anonymizeSelf(ctx, t.tripId, {}), 'ERR_UNAUTHENTICATED');
  await rejects(anonymizeSelf(ctx, t.tripId, { userId: uuid() }), 'ERR_NOT_FOUND');
});

test('UC-17 còn số dư hoặc PENDING thì cần cờ UNSETTLED; khoản PENDING liên quan bị hủy, số tiền được giữ, tổng vẫn 0', async () => {
  const f = await finalizedTrip(['Bình', 'Cúc']);
  const [bob, cuc] = f.members as [(typeof f.members)[0], (typeof f.members)[0]];
  const orgId = await orgMemberId(f.tripId);
  await addExpense(f.tripId, orgId, { [orgId]: 30_000, [bob.memberId]: 30_000, [cuc.memberId]: 30_000 });
  const pid = await settle(f.tripId, bob.memberId, orgId, 10_000);
  let err: { code: string; details?: { reasons: string[] } } | undefined;
  try {
    await anonymizeSelf(ctx, f.tripId, bob.cred);
  } catch (e) {
    err = e as typeof err;
  }
  assert.equal(err?.code, 'ERR_CONFIRM_REQUIRED');
  assert.deepEqual(err?.details?.reasons, ['UNSETTLED']);
  assert.equal(
    (await pool.query('select anonymized_at from members where id = $1', [bob.memberId])).rows[0]
      .anonymized_at,
    null,
  );
  await anonymizeSelf(ctx, f.tripId, bob.cred, { confirm: ['UNSETTLED'] });
  assert.equal(
    (await pool.query('select status from settlements where id = $1', [pid])).rows[0].status,
    'CANCELLED',
  );
  const c = await pool.connect();
  try {
    const l = await loadLedger(c, f.tripId);
    assert.equal(l.net.get(bob.memberId), -30_000);
    assert.equal(
      [...l.net.values()].reduce((x, y) => x + y, 0),
      0,
    );
  } finally {
    c.release();
  }
  // chỉ có PENDING, số dư bằng 0
  const g = await finalizedTrip(['Dũng']);
  await settle(g.tripId, g.members[0]!.memberId, await orgMemberId(g.tripId), 500);
  await rejects(anonymizeSelf(ctx, g.tripId, g.members[0]!.cred), 'ERR_CONFIRM_REQUIRED');
});

test('UC-17 ẩn danh được cả khi kèo đã CLOSED (BR-22)', async () => {
  const f = await finalizedTrip(['Bình']);
  await closeTrip(ctx, f.tripId, f.org);
  await anonymizeSelf(ctx, f.tripId, f.members[0]!.cred);
});

test('UC-17 A1 xóa tài khoản: còn kèo đang mở thì ERR_ACTIVE_TRIPS và không đổi gì', async () => {
  const t = await newTrip('Kèo mở');
  await rejects(deleteAccount(ctx, t.userId), 'ERR_ACTIVE_TRIPS');
  assert.equal(
    (await pool.query('select organizer_user_id from trips where id = $1', [t.tripId])).rows[0]
      .organizer_user_id,
    t.userId,
  );
  assert.equal(
    (await pool.query('select count(*)::int n from account_deletions where user_id = $1', [t.userId])).rows[0]
      .n,
    0,
  );
  await cancelTrip(ctx, t.tripId, { userId: t.userId });
  await deleteAccount(ctx, t.userId);
});

test('UC-17 A1 xóa tài khoản: ẩn danh hồ sơ tổ chức ở mọi kèo, bỏ organizer_user_id, ghi account_deletions, gọi dịch vụ xác thực, không còn tên', async () => {
  const userId = uuid(),
    calls: string[] = [];
  const c2 = {
    ...ctx,
    authAdmin: {
      deleteUser: async (u: string) => {
        calls.push(u);
      },
    },
  };
  const mk = (name: string) =>
    createTrip(c2, {
      userId,
      idempotencyKey: uuid(),
      body: { name, displayName: 'Quynhzyx Tổ Chức', windowStart: '2026-12-10', windowEnd: '2026-12-14' },
    });
  const t1 = (await mk('Kèo 1')).tripId,
    t2 = (await mk('Kèo 2')).tripId;
  await cancelTrip(c2, t1, { userId });
  await cancelTrip(c2, t2, { userId });
  assert.ok((await findEverywhere('Quynhzyx')).length > 0);
  await deleteAccount(c2, userId);
  assert.deepEqual(await findEverywhere('Quynhzyx'), []);
  assert.deepEqual(calls, [userId]);
  assert.equal(
    (await pool.query('select count(*)::int n from trips where organizer_user_id = $1', [userId])).rows[0].n,
    0,
  );
  assert.equal(
    (
      await pool.query(
        'select count(*)::int n from members where trip_id = any($1) and anonymized_at is not null and is_organizer',
        [[t1, t2]],
      )
    ).rows[0].n,
    2,
  );
  assert.equal(
    (await pool.query('select count(*)::int n from account_deletions where user_id = $1', [userId])).rows[0]
      .n,
    1,
  );
  await rejects(
    createTrip(c2, {
      userId,
      idempotencyKey: uuid(),
      body: { name: 'Mới', displayName: 'X', windowStart: '2026-12-10', windowEnd: '2026-12-14' },
    }),
    'ERR_UNAUTHENTICATED',
  );
  await rejects(getOverview(c2, t1, { userId }), 'ERR_NOT_FOUND'); // không còn là người tổ chức
});

test('UC-17 A1 bước xóa ở dịch vụ xác thực lỗi giữa chừng: dữ liệu đã ẩn danh, dòng account_deletions còn, gọi lại được an toàn', async () => {
  const userId = uuid();
  let fail = true;
  let n = 0;
  const c2 = {
    ...ctx,
    authAdmin: {
      deleteUser: async () => {
        n++;
        if (fail) throw new Error('mạng lỗi');
      },
    },
  };
  const { tripId } = await createTrip(c2, {
    userId,
    idempotencyKey: uuid(),
    body: { name: 'K', displayName: 'Ngườitổchứcq', windowStart: '2026-12-10', windowEnd: '2026-12-14' },
  });
  await cancelTrip(c2, tripId, { userId });
  await assert.rejects(deleteAccount(c2, userId), (e: { code?: string }) => e.code === 'ERR_INTERNAL');
  assert.equal(
    (await pool.query('select count(*)::int n from account_deletions where user_id = $1', [userId])).rows[0]
      .n,
    1,
  ); // vẫn giữ
  assert.deepEqual(await findEverywhere('Ngườitổchứcq'), []);
  fail = false;
  await deleteAccount(c2, userId); // gọi lại: không có kèo nào, vẫn chạy bước xác thực
  assert.equal(n, 2);
  assert.equal(
    (await pool.query('select count(*)::int n from account_deletions where user_id = $1', [userId])).rows[0]
      .n,
    1,
  );
});

test('UC-17 A1 còn số dư ở kèo đã đóng: cần cờ UNSETTLED, báo kèo nào', async () => {
  const f = await finalizedTrip(['Bình']);
  const orgId = await orgMemberId(f.tripId);
  await addExpense(f.tripId, orgId, { [orgId]: 9_000, [f.members[0]!.memberId]: 9_000 });
  await closeTrip(ctx, f.tripId, f.org, { confirm: ['UNSETTLED'] });
  let err: { code: string; details?: { tripIds: string[] } } | undefined;
  try {
    await deleteAccount(ctx, f.userId);
  } catch (e) {
    err = e as typeof err;
  }
  assert.equal(err?.code, 'ERR_CONFIRM_REQUIRED');
  assert.deepEqual(err?.details?.tripIds, [f.tripId]);
  await deleteAccount(ctx, f.userId, { confirm: ['UNSETTLED'] });
});

test('BR-26 xóa tài khoản và tạo kèo cùng lúc: không bao giờ còn kèo mở của tài khoản đã xóa', async () => {
  for (let i = 0; i < 12; i++) {
    const userId = uuid();
    const done = await createTrip(ctx, {
      userId,
      idempotencyKey: uuid(),
      body: { name: 'Đã có', displayName: 'A', windowStart: '2026-12-10', windowEnd: '2026-12-14' },
    });
    await cancelTrip(ctx, done.tripId, { userId });
    const [del, cre] = await Promise.allSettled([
      deleteAccount(ctx, userId),
      createTrip(ctx, {
        userId,
        idempotencyKey: uuid(),
        body: { name: 'Song song', displayName: 'A', windowStart: '2026-12-10', windowEnd: '2026-12-14' },
      }),
    ]);
    if (cre.status === 'fulfilled')
      assert.equal(code(del), 'ERR_ACTIVE_TRIPS'); // kèo mới tạo trước: xóa bị chặn
    else {
      assert.equal(code(cre), 'ERR_UNAUTHENTICATED');
      assert.equal(del.status, 'fulfilled');
    } // xóa trước: tạo bị từ chối
    const open = (
      await pool.query(
        "select count(*)::int n from trips where organizer_user_id = $1 and status not in ('CLOSED','CANCELLED')",
        [userId],
      )
    ).rows[0].n;
    const deleted = (
      await pool.query('select count(*)::int n from account_deletions where user_id = $1', [userId])
    ).rows[0].n;
    assert.ok(!(deleted === 1 && open > 0), 'tài khoản đã xóa mà vẫn còn kèo mở');
  }
});

test('UC-18 đổi tên: tăng version, kiểm tra BR-02, sai version ERR_VERSION, chỉ người tổ chức, không sửa kèo đã đóng', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const org = { userId: t.userId };
  const v1 = (await pool.query('select version from trips where id = $1', [t.tripId])).rows[0].version;
  await rejects(
    renameTrip(ctx, t.tripId, { sessionToken: bob.sessionToken! }, { name: 'X', version: v1 }),
    'ERR_FORBIDDEN',
  );
  await rejects(renameTrip(ctx, t.tripId, org, { name: 'Mới', version: v1 + 5 }), 'ERR_VERSION'); // E1
  for (const name of ['', '   ', 'x'.repeat(81), 'a\u0000b'])
    await rejects(renameTrip(ctx, t.tripId, org, { name, version: v1 }), 'ERR_VALIDATION');
  await rejects(renameTrip(ctx, t.tripId, org, { name: 'Mới', version: '1' }), 'ERR_VALIDATION');
  const r = await renameTrip(ctx, t.tripId, org, { name: '  Phú   Quốc  ', version: v1 });
  assert.equal(r.name, 'Phú Quốc');
  assert.equal(r.version, v1 + 1);
  await rejects(renameTrip(ctx, t.tripId, org, { name: 'Lại', version: v1 }), 'ERR_VERSION'); // phiên bản cũ
  await cancelTrip(ctx, t.tripId, org);
  await rejects(renameTrip(ctx, t.tripId, org, { name: 'Sau khi hủy', version: v1 + 2 }), 'ERR_STATE');
});

test('UC-18 hai lần đổi tên cùng version: một thắng, một ERR_VERSION', async () => {
  const t = await newTrip();
  const v = (await pool.query('select version from trips where id = $1', [t.tripId])).rows[0].version;
  const rs = await Promise.allSettled(
    ['A', 'B', 'C'].map((name) => renameTrip(ctx, t.tripId, { userId: t.userId }, { name, version: v })),
  );
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs) if (r.status === 'rejected') assert.equal(code(r), 'ERR_VERSION');
});

test('UC-18 A1 gia hạn bầu: sau hạn cũ, trong 10 phút..30 ngày, làm được cả khi đã hết hạn và mở lại bỏ phiếu', async () => {
  const v = await votingTrip(['Bình']);
  const bob = v.members[0]!.cred;
  const ext = (d: string) => extendVoteDeadline(ctx, v.tripId, v.org, { voteDeadline: d });
  await rejects(ext(iso(D)), 'ERR_VALIDATION'); // bằng hạn cũ: chưa "sau"
  await rejects(ext(iso(D - 1000)), 'ERR_VALIDATION'); // trước hạn cũ
  await rejects(ext(iso(31 * D)), 'ERR_VALIDATION'); // quá 30 ngày
  await rejects(ext('mai'), 'ERR_VALIDATION');
  await rejects(extendVoteDeadline(ctx, v.tripId, bob, { voteDeadline: iso(2 * D) }), 'ERR_FORBIDDEN');
  shift(D + H); // hết hạn bầu
  await rejects(vote(v.tripId, bob, [v.optionIds[0]!]), 'ERR_DEADLINE_PASSED');
  const r = await ext(iso(D)); // vẫn gia hạn được
  await vote(v.tripId, bob, [v.optionIds[0]!]);
  assert.equal(
    (
      await pool.query('select vote_deadline from trips where id = $1', [v.tripId])
    ).rows[0].vote_deadline.toISOString(),
    r.voteDeadline,
  );
  shift(-(D + H));
  const c = await newTrip();
  await rejects(
    extendVoteDeadline(ctx, c.tripId, { userId: c.userId }, { voteDeadline: iso(D) }),
    'ERR_STATE',
  ); // COLLECTING
});

test('UC-18 A2 gia hạn xác nhận: chỉ FINALIZED, hạn mới sau hạn cũ và ở tương lai; cho vào lại sau khi hết hạn (UC-11)', async () => {
  const f = await finalizedTrip(['Bình', 'Cúc']);
  const cuc = f.members[1]!.cred;
  const ext = (d: string) => extendConfirmDeadline(ctx, f.tripId, f.org, { confirmDeadline: d });
  const old = iso(2 * D);
  await rejects(ext(old), 'ERR_VALIDATION'); // bằng hạn cũ
  await rejects(ext(iso(D)), 'ERR_VALIDATION'); // trước hạn cũ
  await rejects(ext('2026-12-30T00:00:00'), 'ERR_VALIDATION');
  shift(3 * D); // quá hạn xác nhận
  await rejects(setParticipation(ctx, f.tripId, cuc, { participation: 'JOINED' }), 'ERR_DEADLINE_PASSED');
  await rejects(ext(iso(-D)), 'ERR_VALIDATION'); // hạn mới phải ở tương lai
  await ext(iso(D));
  await setParticipation(ctx, f.tripId, cuc, { participation: 'JOINED' }); // nghiệm thu UC-11: gia hạn thì vào lại được
  shift(-3 * D);
  const v = await votingTrip();
  await rejects(extendConfirmDeadline(ctx, v.tripId, v.org, { confirmDeadline: iso(5 * D) }), 'ERR_STATE');
});

test('UC-18 A3 hủy vòng bầu khi chưa có phiếu hợp lệ: xóa phương án, hạn, mọi phiếu; về COLLECTING và mở bầu lại được', async () => {
  const v = await votingTrip(['Bình', 'Cúc']);
  const ver = () =>
    pool
      .query('select version from trips where id = $1', [v.tripId])
      .then((r) => r.rows[0].version as number);
  await vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]);
  await rejects(cancelPoll(ctx, v.tripId, v.org, { version: await ver() }), 'ERR_HAS_BALLOTS'); // E2
  await pool.query('update members set removed_at = now() where id = $1', [v.members[0]!.memberId]); // phiếu duy nhất thuộc người đã gỡ
  await vote(v.tripId, v.members[1]!.cred, [], true).then(() =>
    pool.query('delete from ballots where member_id = $1', [v.members[1]!.memberId]),
  ); // dọn để chỉ còn phiếu không hợp lệ
  await rejects(cancelPoll(ctx, v.tripId, v.org, { version: (await ver()) + 3 }), 'ERR_VERSION');
  const r = await cancelPoll(ctx, v.tripId, v.org, { version: await ver() });
  assert.equal(r.status, 'COLLECTING');
  const tr = (await pool.query('select status, vote_deadline from trips where id = $1', [v.tripId])).rows[0];
  assert.equal(tr.status, 'COLLECTING');
  assert.equal(tr.vote_deadline, null);
  assert.equal(
    (await pool.query('select count(*)::int n from poll_options where trip_id = $1', [v.tripId])).rows[0].n,
    0,
  );
  assert.equal(
    (
      await pool.query(
        'select count(*)::int n from ballots b join members m on m.id = b.member_id where m.trip_id = $1',
        [v.tripId],
      )
    ).rows[0].n,
    0,
  ); // không có phiếu mồ côi
  await rejects(cancelPoll(ctx, v.tripId, v.org, { version: r.version }), 'ERR_STATE'); // không còn ở VOTING
  const again = await openPoll(ctx, v.tripId, v.org, { options: [opt(1), opt(2)], voteDeadline: iso(D) }); // mở lại được
  assert.equal(again.status, 'VOTING');
  await rejects(cancelPoll(ctx, v.tripId, v.members[1]!.cred, { version: 1 }), 'ERR_FORBIDDEN');
});

test('UC-18 nghiệm thu: phiếu đầu tiên và lệnh hủy vòng gửi đồng thời không tạo phiếu mồ côi', async () => {
  for (let i = 0; i < 15; i++) {
    const v = await votingTrip(['Bình']);
    const version = (await pool.query('select version from trips where id = $1', [v.tripId])).rows[0].version;
    const [cancel, bal] = await Promise.allSettled([
      cancelPoll(ctx, v.tripId, v.org, { version }),
      vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]),
    ]);
    const ballots = (
      await pool.query(
        'select count(*)::int n from ballots b join members m on m.id = b.member_id where m.trip_id = $1',
        [v.tripId],
      )
    ).rows[0].n;
    const status = (await pool.query('select status from trips where id = $1', [v.tripId])).rows[0].status;
    if (cancel.status === 'fulfilled') {
      assert.equal(code(bal), 'ERR_STATE');
      assert.equal(ballots, 0);
      assert.equal(status, 'COLLECTING');
    } else {
      assert.equal(code(cancel), 'ERR_HAS_BALLOTS');
      assert.equal(bal.status, 'fulfilled');
      assert.equal(ballots, 1);
      assert.equal(status, 'VOTING');
    }
  }
});
