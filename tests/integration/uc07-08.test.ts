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
  finalize,
  iso,
  D,
  opt,
} from './helpers.ts';
import { setAvailability } from '../../src/server/application/uc07-availability.ts';
import { openPoll } from '../../src/server/application/uc08-open-poll.ts';
import { getOverview } from '../../src/server/application/uc06-overview.ts';

after(() => pool.end());
const day = (d: number) => '2026-12-' + String(d).padStart(2, '0'); // khung của newTrip: 10–14/12

test('UC-07 lưu ngày rảnh và ngân sách; lưu lại thay toàn bộ; rỗng và null được', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const cred = { sessionToken: bob.sessionToken! };
  const r1 = await setAvailability(ctx, t.tripId, cred, {
    days: [day(12), day(10), day(10)],
    budgetVnd: 3_000_000,
  });
  assert.deepEqual(r1.days, [day(10), day(12)]); // bỏ trùng, sắp xếp
  assert.equal(r1.budgetVnd, 3_000_000);
  const r2 = await setAvailability(ctx, t.tripId, cred, { days: [day(11)], budgetVnd: null }); // A2
  assert.deepEqual(r2.days, [day(11)]);
  const ov = await getOverview(ctx, t.tripId, cred);
  assert.deepEqual(ov.me.availableDays, [day(11)]);
  assert.equal(ov.me.budgetVnd, null);
  await setAvailability(ctx, t.tripId, cred, { days: [], budgetVnd: 1 }); // A1
  assert.equal(
    (await pool.query('select count(*)::int n from availability where member_id = $1', [bob.memberId]))
      .rows[0].n,
    0,
  );
  assert.ok(
    (await pool.query('select availability_updated_at from members where id = $1', [bob.memberId])).rows[0]
      .availability_updated_at,
  );
  // người tổ chức cũng khai được
  await setAvailability(ctx, t.tripId, { userId: t.userId }, { days: [day(10)], budgetVnd: 2_000_000 });
});

test('UC-07 dữ liệu sai: ngoài khung, ngày không có thật, ngân sách ngoài 1..1e9, trường lạ; lỗi giữa chừng giữ nguyên dữ liệu cũ', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const cred = { sessionToken: bob.sessionToken! };
  await setAvailability(ctx, t.tripId, cred, { days: [day(10), day(11)], budgetVnd: 5_000_000 });
  const bad = (b: object) => rejects(setAvailability(ctx, t.tripId, cred, b), 'ERR_VALIDATION');
  await bad({ days: [day(10), '2026-12-09'], budgetVnd: 1 }); // E1: trước khung
  await bad({ days: ['2026-12-15'], budgetVnd: 1 }); // sau khung
  await bad({ days: ['2026-12-32'], budgetVnd: 1 });
  await bad({ days: ['abc'], budgetVnd: 1 });
  await bad({ days: [day(10)], budgetVnd: 0 });
  await bad({ days: [day(10)], budgetVnd: 1_000_000_001 });
  await bad({ days: [day(10)], budgetVnd: 1.5 });
  await bad({ days: [day(10)], budgetVnd: -5 });
  await bad({ days: [day(10)] }); // thiếu budgetVnd
  await bad({ days: [day(10)], budgetVnd: 1, extra: true });
  await setAvailability(ctx, t.tripId, cred, { days: [day(10)], budgetVnd: 1_000_000_000 }); // biên trên hợp lệ
  // sau chuỗi lỗi: bản hợp lệ gần nhất còn nguyên
  const ov = await getOverview(ctx, t.tripId, cred);
  assert.deepEqual(ov.me.availableDays, [day(10)]);
  await bad({ days: [day(11), '2026-12-99'], budgetVnd: 7 });
  const ov2 = await getOverview(ctx, t.tripId, cred);
  assert.deepEqual(ov2.me.availableDays, [day(10)]);
  assert.equal(ov2.me.budgetVnd, 1_000_000_000);
});

test('UC-07 trạng thái: sửa được khi COLLECTING và VOTING (cả sau hạn bầu), không sửa khi đã chốt', async () => {
  const v = await votingTrip();
  const cred = v.members[0]!.cred;
  await setAvailability(ctx, v.tripId, cred, { days: [day(10)], budgetVnd: 1 });
  clock.t = new Date(clock.t.getTime() + 2 * D); // quá hạn bầu
  await setAvailability(ctx, v.tripId, cred, { days: [day(11)], budgetVnd: 1 }); // hết hạn bầu không khóa UC-07
  clock.t = new Date(clock.t.getTime() - 2 * D);
  await vote(v.tripId, cred, [v.optionIds[0]!]);
  await finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] });
  await rejects(setAvailability(ctx, v.tripId, cred, { days: [day(12)], budgetVnd: 1 }), 'ERR_STATE'); // E2
});

test('UC-07 quyền: không đăng nhập 401, người ngoài kèo 404; nhật ký không chứa ngân sách', async () => {
  const t = await newTrip(),
    other = await newTrip();
  const bob = await join(t.token, 'Bình');
  await rejects(setAvailability(ctx, t.tripId, {}, { days: [], budgetVnd: null }), 'ERR_UNAUTHENTICATED');
  await rejects(
    setAvailability(ctx, t.tripId, { userId: other.userId }, { days: [], budgetVnd: null }),
    'ERR_NOT_FOUND',
  );
  await rejects(
    setAvailability(ctx, uuid(), { userId: t.userId }, { days: [], budgetVnd: null }),
    'ERR_NOT_FOUND',
  );
  await setAvailability(
    ctx,
    t.tripId,
    { sessionToken: bob.sessionToken! },
    { days: [day(10)], budgetVnd: 7_654_321 },
  );
  const logs = JSON.stringify(
    (await pool.query('select * from audit_logs where trip_id = $1', [t.tripId])).rows,
  );
  assert.ok(!logs.includes('7654321'));
  assert.ok(logs.includes('AVAILABILITY_SET'));
});

test('UC-07 hai lần lưu đồng thời: kết quả đúng là một trong hai bản, không trộn', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const cred = { sessionToken: bob.sessionToken! };
  for (let i = 0; i < 8; i++) {
    const A = { days: [day(10), day(11)], budgetVnd: 1_000_000 },
      B = { days: [day(13), day(14)], budgetVnd: 2_000_000 };
    await Promise.all([setAvailability(ctx, t.tripId, cred, A), setAvailability(ctx, t.tripId, cred, B)]);
    const ov = await getOverview(ctx, t.tripId, cred);
    const got = JSON.stringify({ days: ov.me.availableDays, budgetVnd: ov.me.budgetVnd });
    assert.ok(got === JSON.stringify(A) || got === JSON.stringify(B), 'bị trộn: ' + got);
  }
});

test('UC-08 mở bình chọn: kèo sang VOTING, có 3 phương án đúng thứ tự, version tăng, cảnh báo khi chưa ai khai ngày', async () => {
  const t = await newTrip();
  const r = await openPoll(
    ctx,
    t.tripId,
    { userId: t.userId },
    {
      options: [opt(1, { note: '  có ghi chú ' }), opt(2, { note: '   ' }), opt(3, { note: null })],
      voteDeadline: iso(D),
    },
  );
  assert.equal(r.status, 'VOTING');
  assert.deepEqual(r.warnings, ['NO_AVAILABILITY']); // A1
  const rows = (
    await pool.query('select position, title, note from poll_options where trip_id = $1 order by position', [
      t.tripId,
    ])
  ).rows;
  assert.deepEqual(
    rows.map((x) => [x.position, x.title, x.note]),
    [
      [1, 'PA 1', 'có ghi chú'],
      [2, 'PA 2', null],
      [3, 'PA 3', null],
    ],
  );
  const tr = (await pool.query('select status, version, vote_deadline from trips where id = $1', [t.tripId]))
    .rows[0];
  assert.equal(tr.status, 'VOTING');
  assert.equal(tr.version, 2);
  assert.equal(tr.vote_deadline.toISOString(), r.voteDeadline);
  // có người khai ngày thì không còn cảnh báo
  const t2 = await newTrip();
  await setAvailability(ctx, t2.tripId, { userId: t2.userId }, { days: [day(10)], budgetVnd: null });
  assert.deepEqual(
    (
      await openPoll(
        ctx,
        t2.tripId,
        { userId: t2.userId },
        { options: [opt(1), opt(2)], voteDeadline: iso(D) },
      )
    ).warnings,
    [],
  );
});

test('UC-08 quyền: chỉ người tổ chức; 2 phương án là đủ, 1 hoặc 4 thì sai', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  const body = { options: [opt(1), opt(2)], voteDeadline: iso(D) };
  await rejects(openPoll(ctx, t.tripId, { sessionToken: bob.sessionToken! }, body), 'ERR_FORBIDDEN');
  await rejects(openPoll(ctx, t.tripId, {}, body), 'ERR_UNAUTHENTICATED');
  await rejects(openPoll(ctx, t.tripId, { userId: uuid() }, body), 'ERR_NOT_FOUND');
  await rejects(openPoll(ctx, t.tripId, t, { options: [opt(1)], voteDeadline: iso(D) }), 'ERR_VALIDATION');
  await rejects(
    openPoll(ctx, t.tripId, t, { options: [opt(1), opt(2), opt(3), opt(4)], voteDeadline: iso(D) }),
    'ERR_VALIDATION',
  );
  await openPoll(ctx, t.tripId, t, body);
});

test('UC-08 dữ liệu phương án: độ dài, ngày trong khung và đúng thứ tự, chi phí; lỗi thì kèo vẫn COLLECTING và không có phương án', async () => {
  const t = await newTrip();
  const run = (o: object) =>
    openPoll(ctx, t.tripId, t, { options: [opt(1), opt(2, o)], voteDeadline: iso(D) });
  for (const o of [
    { title: '' },
    { title: 'x'.repeat(81) },
    { destination: '  ' },
    { destination: 'y'.repeat(121) },
    { note: 'z'.repeat(501) },
    { startDate: '2026-12-09' },
    { endDate: '2026-12-15' },
    { startDate: '2026-12-13', endDate: '2026-12-12' },
    { startDate: '2026-02-30' },
    { estCostVnd: -1 },
    { estCostVnd: 1_000_000_001 },
    { estCostVnd: 1.5 },
    { title: 'a\u0000b' },
  ])
    await rejects(run(o), 'ERR_VALIDATION');
  assert.equal(
    (await pool.query('select count(*)::int n from poll_options where trip_id = $1', [t.tripId])).rows[0].n,
    0,
  );
  assert.equal(
    (await pool.query('select status from trips where id = $1', [t.tripId])).rows[0].status,
    'COLLECTING',
  );
  // biên hợp lệ: 80/120/500 ký tự (đếm theo ký tự Unicode), chi phí 0 và 1e9, ngày đúng đầu và cuối khung
  await run({
    title: 'ê'.repeat(80),
    destination: 'ô'.repeat(120),
    note: 'n'.repeat(500),
    estCostVnd: 0,
    startDate: '2026-12-10',
    endDate: '2026-12-14',
  });
});

test('UC-08 hạn bầu: đúng 10 phút và đúng 30 ngày hợp lệ, lệch một giây thì sai; chuỗi không có múi giờ bị từ chối', async () => {
  const mk = async (deadline: string) => {
    const t = await newTrip();
    return openPoll(ctx, t.tripId, t, { options: [opt(1), opt(2)], voteDeadline: deadline });
  };
  await mk(iso(10 * 60_000));
  await mk(iso(30 * D));
  await rejects(mk(iso(10 * 60_000 - 1000)), 'ERR_VALIDATION');
  await rejects(mk(iso(30 * D + 1000)), 'ERR_VALIDATION');
  await rejects(mk(iso(-D)), 'ERR_VALIDATION');
  await rejects(mk('2026-12-03T10:00:00'), 'ERR_VALIDATION');
  await rejects(mk('mai'), 'ERR_VALIDATION');
  await mk(new Date(clock.t.getTime() + D).toISOString().replace('Z', '+00:00')); // múi giờ dạng +hh:mm cũng nhận
});

test('UC-08 chỉ mở được một lần; kèo không ở COLLECTING báo ERR_STATE', async () => {
  const v = await votingTrip();
  await rejects(
    openPoll(ctx, v.tripId, v.org, { options: [opt(1), opt(2)], voteDeadline: iso(D) }),
    'ERR_STATE',
  ); // E2
  await pool.query("update trips set status = 'CANCELLED' where id = $1", [v.tripId]);
  await rejects(
    openPoll(ctx, v.tripId, v.org, { options: [opt(1), opt(2)], voteDeadline: iso(D) }),
    'ERR_STATE',
  );
});

test('UC-08 nghiệm thu: nhiều yêu cầu mở cùng lúc chỉ tạo đúng một bộ phương án', async () => {
  const t = await newTrip();
  const rs = await Promise.allSettled(
    [1, 2, 3, 4].map((i) =>
      openPoll(ctx, t.tripId, t, { options: [opt(1), opt(2), opt(3)], voteDeadline: iso(D + i * 1000) }),
    ),
  );
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs)
    if (r.status === 'rejected') assert.equal((r.reason as { code: string }).code, 'ERR_STATE');
  assert.equal(
    (await pool.query('select count(*)::int n from poll_options where trip_id = $1', [t.tripId])).rows[0].n,
    3,
  );
});
