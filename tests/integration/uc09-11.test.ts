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
  H,
  opt,
} from './helpers.ts';
import { submitBallot } from '../../src/server/application/uc09-ballot.ts';
import { finalizeTrip } from '../../src/server/application/uc10-finalize.ts';
import { setParticipation } from '../../src/server/application/uc11-participation.ts';
import { openPoll } from '../../src/server/application/uc08-open-poll.ts';
import { getOverview } from '../../src/server/application/uc06-overview.ts';

after(() => pool.end());
const shift = (ms: number) => {
  clock.t = new Date(clock.t.getTime() + ms);
};

test('UC-09 bỏ phiếu nhiều phương án; gửi lại cùng phiếu không tăng số đếm; sửa phiếu thay phiếu cũ', async () => {
  const v = await votingTrip();
  const [bob, cuc] = v.members as [(typeof v.members)[0], (typeof v.members)[0]];
  const [a, b, c] = v.optionIds as [string, string, string];
  const r1 = await vote(v.tripId, bob.cred, [a, b]);
  assert.deepEqual(r1.tally, { perOption: { [a]: 1, [b]: 1, [c]: 0 }, none: 0, total: 1 });
  const r2 = await vote(v.tripId, bob.cred, [b, a, a]); // cùng phiếu, khác thứ tự, trùng lặp
  assert.deepEqual(r2.tally, r1.tally);
  const r3 = await vote(v.tripId, bob.cred, [c]); // A2: thay phiếu
  assert.deepEqual(r3.tally, { perOption: { [a]: 0, [b]: 0, [c]: 1 }, none: 0, total: 1 });
  const r4 = await vote(v.tripId, cuc.cred, [], true); // A1: không đi được phương án nào
  assert.deepEqual(r4.tally, { perOption: { [a]: 0, [b]: 0, [c]: 1 }, none: 1, total: 2 });
  const r5 = await vote(v.tripId, v.org, [a]); // người tổ chức cũng bỏ phiếu
  assert.equal(r5.tally.total, 3);
  const r6 = await vote(v.tripId, cuc.cred, [a, c]); // từ "không đi được" sang chọn phương án: cờ none phải về false
  assert.equal(r6.tally.none, 0);
  assert.equal(
    (
      await pool.query('select count(*)::int n from ballots where member_id = any($1)', [
        [bob.memberId, cuc.memberId],
      ])
    ).rows[0].n,
    2,
  );
});

test('UC-09 E1 phiếu sai: rỗng mà không chọn A1, vừa A1 vừa chọn, phương án lạ, phương án của kèo khác, trường lạ', async () => {
  const v = await votingTrip(),
    other = await votingTrip();
  const bob = v.members[0]!.cred;
  const bad = (b: object) => rejects(submitBallot(ctx, v.tripId, bob, b), 'ERR_VALIDATION');
  await bad({ optionIds: [], noneOfThem: false });
  await bad({ optionIds: [v.optionIds[0]], noneOfThem: true });
  await bad({ optionIds: [uuid()], noneOfThem: false });
  await bad({ optionIds: [other.optionIds[0]], noneOfThem: false });
  await bad({ optionIds: ['không-phải-uuid'], noneOfThem: false });
  await bad({ optionIds: [v.optionIds[0]] });
  await bad({ optionIds: [v.optionIds[0]], noneOfThem: false, x: 1 });
  assert.equal(
    (await pool.query('select count(*)::int n from ballots where member_id = $1', [v.members[0]!.memberId]))
      .rows[0].n,
    0,
  );
});

test('UC-09 sai phiếu không làm mất phiếu cũ', async () => {
  const v = await votingTrip();
  const bob = v.members[0]!;
  await vote(v.tripId, bob.cred, [v.optionIds[0]!]);
  await rejects(vote(v.tripId, bob.cred, [uuid()]), 'ERR_VALIDATION');
  const ov = await getOverview(ctx, v.tripId, bob.cred);
  assert.deepEqual(ov.me.ballot, { noneOfThem: false, optionIds: [v.optionIds[0]] });
});

test('UC-09 hạn bầu: trước hạn 1ms nhận, đúng hạn từ chối, giờ máy chủ quyết định', async () => {
  const v = await votingTrip();
  const bob = v.members[0]!.cred;
  const dl = new Date(iso(D));
  clock.t = new Date(dl.getTime() - 1);
  await vote(v.tripId, bob, [v.optionIds[0]!]);
  clock.t = dl;
  await rejects(vote(v.tripId, bob, [v.optionIds[1]!]), 'ERR_DEADLINE_PASSED'); // nghiệm thu: đúng thời điểm hạn bị từ chối
  clock.t = new Date(dl.getTime() + H);
  await rejects(vote(v.tripId, bob, [v.optionIds[1]!]), 'ERR_DEADLINE_PASSED');
  const ov = await getOverview(ctx, v.tripId, bob);
  assert.deepEqual(ov.me.ballot?.optionIds, [v.optionIds[0]]); // phiếu cũ giữ nguyên
  clock.t = new Date(dl.getTime() - D);
});

test('UC-09 trạng thái: COLLECTING, FINALIZED, CANCELLED đều ERR_STATE; quyền: 401 và 404; người bị gỡ mất quyền', async () => {
  const t = await newTrip();
  const bob = await join(t.token, 'Bình');
  await rejects(vote(t.tripId, { sessionToken: bob.sessionToken! }, [uuid()]), 'ERR_STATE'); // chưa mở bầu
  const v = await votingTrip(['Bình', 'Cúc']);
  await rejects(vote(v.tripId, {}, [v.optionIds[0]!]), 'ERR_UNAUTHENTICATED');
  await rejects(vote(v.tripId, { userId: t.userId }, [v.optionIds[0]!]), 'ERR_NOT_FOUND');
  await rejects(
    vote(v.tripId, { sessionToken: bob.sessionToken! }, [v.optionIds[0]!]),
    'ERR_UNAUTHENTICATED',
  ); // phiên của kèo khác
  await pool.query('update members set removed_at = now() where id = $1', [v.members[1]!.memberId]);
  await rejects(vote(v.tripId, v.members[1]!.cred, [v.optionIds[0]!]), 'ERR_UNAUTHENTICATED');
  await vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]);
  await finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] });
  await rejects(vote(v.tripId, v.members[0]!.cred, [v.optionIds[1]!]), 'ERR_STATE'); // E3
});

test('UC-10 chỉ người tổ chức; chưa có phiếu thì ERR_NO_BALLOT; phiếu của người đã gỡ không tính', async () => {
  const v = await votingTrip(['Bình', 'Cúc']);
  const [bob, cuc] = v.members as [(typeof v.members)[0], (typeof v.members)[0]];
  await rejects(finalize(v.tripId, bob.cred, v.optionIds[0]!), 'ERR_FORBIDDEN');
  await rejects(finalize(v.tripId, {}, v.optionIds[0]!), 'ERR_UNAUTHENTICATED');
  await rejects(finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] }), 'ERR_NO_BALLOT'); // E1
  await vote(v.tripId, cuc.cred, [v.optionIds[0]!]);
  await pool.query('update members set removed_at = now() where id = $1', [cuc.memberId]); // phiếu duy nhất thuộc người đã gỡ
  await rejects(finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] }), 'ERR_NO_BALLOT');
  await pool.query('update members set removed_at = null where id = $1', [cuc.memberId]);
  await vote(v.tripId, bob.cred, [], true); // phiếu "không đi được" cũng là phiếu hợp lệ
  const r = await finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] });
  assert.equal(r.status, 'FINALIZED');
});

test('UC-10 cờ xác nhận: chốt sớm cần EARLY, chọn phương án ít phiếu cần NOT_TOP, hòa thì đều là nhiều nhất', async () => {
  const v = await votingTrip(['Bình', 'Cúc', 'Dũng']);
  const [bob, cuc, dung] = v.members.map((m) => m.cred) as [object, object, object];
  const [a, b, c] = v.optionIds as [string, string, string];
  await vote(v.tripId, bob, [a]);
  await vote(v.tripId, cuc, [a, b]);
  await vote(v.tripId, dung, [b]);
  // a: 2, b: 2, c: 0 → a và b hòa đứng đầu
  const need = async (id: string, confirm: string[] | undefined) => {
    try {
      await finalize(v.tripId, v.org, id, confirm ? { confirm } : {});
    } catch (e) {
      return e as { code: string; details?: { reasons: string[] } };
    }
    throw new Error('đáng lẽ phải bị yêu cầu xác nhận');
  };
  const e1 = await need(a, undefined);
  assert.equal(e1.code, 'ERR_CONFIRM_REQUIRED');
  assert.deepEqual(e1.details?.reasons, ['EARLY']); // a đứng đầu (hòa) nhưng còn hạn bầu
  const e2 = await need(c, ['EARLY']);
  assert.equal(e2.code, 'ERR_CONFIRM_REQUIRED');
  assert.deepEqual(e2.details?.reasons, ['EARLY', 'NOT_TOP']);
  const e3 = await need(c, ['NOT_TOP']); // thiếu EARLY
  assert.equal(e3.code, 'ERR_CONFIRM_REQUIRED');
  assert.equal(
    (await pool.query('select status from trips where id = $1', [v.tripId])).rows[0].status,
    'VOTING',
  ); // chưa gì đổi
  shift(D + H); // hết hạn bầu: không còn EARLY
  const e4 = await need(c, undefined);
  assert.deepEqual(e4.details?.reasons, ['NOT_TOP']);
  const ok = await finalize(v.tripId, v.org, b, {}); // b hòa đứng đầu, hết hạn: không cần cờ
  assert.equal(ok.finalOptionId, b);
  shift(-(D + H));
});

test('UC-10 chốt xong: lưu phương án và hạn xác nhận, thành viên vẫn PENDING, có nhật ký; chốt lần hai ERR_STATE', async () => {
  const v = await votingTrip();
  await vote(v.tripId, v.members[0]!.cred, [v.optionIds[1]!]);
  shift(2 * D);
  const r = await finalize(v.tripId, v.org, v.optionIds[1]!, {});
  shift(-2 * D);
  const tr = (
    await pool.query('select status, final_option_id, confirm_deadline, version from trips where id = $1', [
      v.tripId,
    ])
  ).rows[0];
  assert.equal(tr.status, 'FINALIZED');
  assert.equal(tr.final_option_id, v.optionIds[1]);
  assert.equal(tr.confirm_deadline.toISOString(), r.confirmDeadline);
  assert.equal(tr.version, 3);
  assert.equal(
    (
      await pool.query(
        "select count(*)::int n from members where trip_id = $1 and participation <> 'PENDING'",
        [v.tripId],
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (
      await pool.query(
        "select count(*)::int n from audit_logs where trip_id = $1 and action = 'TRIP_FINALIZED'",
        [v.tripId],
      )
    ).rows[0].n,
    1,
  );
  await rejects(finalize(v.tripId, v.org, v.optionIds[0]!), 'ERR_STATE'); // E3, không đổi phương án
  assert.equal(
    (await pool.query('select final_option_id from trips where id = $1', [v.tripId])).rows[0].final_option_id,
    v.optionIds[1],
  );
});

test('UC-10 E2 hạn xác nhận phải ở tương lai; phương án phải thuộc kèo; định dạng sai', async () => {
  const v = await votingTrip(),
    other = await votingTrip();
  await vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]);
  const f = (o: object) =>
    finalizeTrip(ctx, v.tripId, v.org, { optionId: v.optionIds[0], confirm: ['EARLY'], ...o });
  await rejects(f({ confirmDeadline: iso(0) }), 'ERR_VALIDATION'); // đúng bây giờ không phải tương lai
  await rejects(f({ confirmDeadline: iso(-H) }), 'ERR_VALIDATION');
  await rejects(f({ confirmDeadline: '2026-12-09T10:00:00' }), 'ERR_VALIDATION');
  await rejects(f({ confirmDeadline: iso(D), optionId: other.optionIds[0] }), 'ERR_VALIDATION');
  await rejects(f({ confirmDeadline: iso(D), optionId: 'x' }), 'ERR_VALIDATION');
  await rejects(f({ confirmDeadline: iso(D), confirm: ['LUNG_TUNG'] }), 'ERR_VALIDATION');
  await f({ confirmDeadline: iso(1000) });
});

test('UC-10 phiếu của người đã gỡ không tính khi xét "nhiều phiếu nhất"', async () => {
  const v = await votingTrip(['Bình', 'Cúc', 'Dũng']);
  const [bob, cuc, dung] = v.members as [(typeof v.members)[0], (typeof v.members)[0], (typeof v.members)[0]];
  const [a, b] = v.optionIds as [string, string, string];
  await vote(v.tripId, bob.cred, [a]);
  await vote(v.tripId, cuc.cred, [a]);
  await vote(v.tripId, dung.cred, [b]);
  shift(2 * D);
  await rejects(finalize(v.tripId, v.org, b, {}), 'ERR_CONFIRM_REQUIRED'); // a đang 2 phiếu, b 1 phiếu
  await pool.query('update members set removed_at = now() where id = any($1)', [
    [bob.memberId, cuc.memberId],
  ]);
  const r = await finalize(v.tripId, v.org, b, {}); // sau khi gỡ, b là nhiều nhất
  shift(-2 * D);
  assert.equal(r.finalOptionId, b);
});

test('UC-10 nghiệm thu: hai lệnh chốt cùng lúc chỉ một thành công', async () => {
  const v = await votingTrip();
  await vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]);
  const rs = await Promise.allSettled(
    [0, 1, 2].map((i) => finalize(v.tripId, v.org, v.optionIds[i]!, { confirm: ['EARLY', 'NOT_TOP'] })),
  );
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  for (const r of rs)
    if (r.status === 'rejected') assert.equal((r.reason as { code: string }).code, 'ERR_STATE');
});

test('UC-10 nghiệm thu: phiếu gửi cùng lúc với lệnh chốt thì hoặc được tính trước khi chốt, hoặc bị từ chối', async () => {
  for (let i = 0; i < 12; i++) {
    const v = await votingTrip(['Bình']);
    const [fin, bal] = await Promise.allSettled([
      finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY', 'NOT_TOP'] }),
      vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]),
    ]);
    const ballots = (
      await pool.query('select count(*)::int n from ballots where member_id = $1', [v.members[0]!.memberId])
    ).rows[0].n;
    const code = (r: PromiseSettledResult<unknown>) =>
      r.status === 'rejected' ? (r.reason as { code: string }).code : 'OK';
    if (fin.status === 'fulfilled') {
      // chốt thành công nghĩa là đã thấy phiếu này khi đếm; phiếu không thể bị bỏ sót hay thêm sau chốt
      assert.equal(bal.status, 'fulfilled', 'chốt được mà phiếu bị từ chối: ' + code(bal));
      assert.equal(ballots, 1);
    } else {
      assert.equal(code(fin), 'ERR_NO_BALLOT');
      assert.equal(bal.status, 'fulfilled'); // chốt trước khi có phiếu thì bị từ chối
    }
  }
});

test('UC-11 xác nhận tham gia và rút; gửi lại trạng thái đang có thành công và không thêm nhật ký', async () => {
  const v = await votingTrip(['Bình', 'Cúc']);
  const [bob, cuc] = v.members as [(typeof v.members)[0], (typeof v.members)[0]];
  const sp = (cred: object, p: string) => setParticipation(ctx, v.tripId, cred, { participation: p });
  await rejects(sp(bob.cred, 'JOINED'), 'ERR_STATE'); // chưa chốt
  await vote(v.tripId, bob.cred, [v.optionIds[0]!]);
  await finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] });
  const r1 = await sp(bob.cred, 'JOINED');
  assert.deepEqual(
    r1.going.map((m) => m.displayName),
    ['Bình'],
  );
  const r2 = await sp(v.org, 'JOINED'); // người tổ chức cũng xác nhận được
  assert.deepEqual(r2.going.map((m) => m.displayName).sort(), ['An', 'Bình']);
  const logs = async () =>
    (
      await pool.query(
        "select count(*)::int n from audit_logs where trip_id = $1 and action = 'PARTICIPATION_SET'",
        [v.tripId],
      )
    ).rows[0].n;
  const before = await logs();
  await sp(bob.cred, 'JOINED'); // A3
  assert.equal(await logs(), before);
  await sp(bob.cred, 'WITHDRAWN'); // A1
  assert.deepEqual(
    (await sp(cuc.cred, 'WITHDRAWN')).going.map((m) => m.displayName),
    ['An'],
  ); // PENDING → WITHDRAWN trực tiếp
  await sp(bob.cred, 'JOINED'); // A2: quay lại trước hạn
  assert.equal(await logs(), before + 3); // bình rút, cúc rút, bình quay lại; lần gửi lại A3 không tính
  for (const bad of ['PENDING', 'joined', '', 5])
    await rejects(setParticipation(ctx, v.tripId, bob.cred, { participation: bad }), 'ERR_VALIDATION');
  await rejects(setParticipation(ctx, v.tripId, {}, { participation: 'JOINED' }), 'ERR_UNAUTHENTICATED');
});

test('UC-11 nghiệm thu: sau hạn vẫn rút được nhưng không vào lại được; gửi lại JOINED khi đang JOINED vẫn thành công', async () => {
  const v = await votingTrip(['Bình', 'Cúc']);
  const [bob, cuc] = v.members as [(typeof v.members)[0], (typeof v.members)[0]];
  await vote(v.tripId, bob.cred, [v.optionIds[0]!]);
  await finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] }); // hạn xác nhận: +2 ngày
  await setParticipation(ctx, v.tripId, bob.cred, { participation: 'JOINED' });
  const dl = new Date(iso(2 * D));
  clock.t = new Date(dl.getTime() - 1);
  await setParticipation(ctx, v.tripId, cuc.cred, { participation: 'JOINED' }); // 1ms trước hạn còn nhận
  await setParticipation(ctx, v.tripId, cuc.cred, { participation: 'WITHDRAWN' });
  clock.t = dl; // đúng hạn: hết hiệu lực
  await rejects(
    setParticipation(ctx, v.tripId, cuc.cred, { participation: 'JOINED' }),
    'ERR_DEADLINE_PASSED',
  ); // E1
  assert.equal(
    (await setParticipation(ctx, v.tripId, bob.cred, { participation: 'JOINED' })).participation,
    'JOINED',
  ); // A3 xét trước E1
  assert.equal(
    (await setParticipation(ctx, v.tripId, bob.cred, { participation: 'WITHDRAWN' })).participation,
    'WITHDRAWN',
  ); // rút sau hạn được
  await rejects(
    setParticipation(ctx, v.tripId, bob.cred, { participation: 'JOINED' }),
    'ERR_DEADLINE_PASSED',
  ); // không vào lại được
  assert.equal(
    (await pool.query('select participation from members where id = $1', [bob.memberId])).rows[0]
      .participation,
    'WITHDRAWN',
  );
  clock.t = new Date(dl.getTime() - 2 * D);
});

test('UC-11 kèo đóng hoặc hủy: ERR_STATE (kể cả gửi lại trạng thái đang có)', async () => {
  const v = await votingTrip(['Bình']);
  const bob = v.members[0]!;
  await vote(v.tripId, bob.cred, [v.optionIds[0]!]);
  await finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] });
  await setParticipation(ctx, v.tripId, bob.cred, { participation: 'JOINED' });
  await pool.query("update trips set status = 'CLOSED' where id = $1", [v.tripId]);
  await rejects(setParticipation(ctx, v.tripId, bob.cred, { participation: 'JOINED' }), 'ERR_STATE');
  await rejects(setParticipation(ctx, v.tripId, bob.cred, { participation: 'WITHDRAWN' }), 'ERR_STATE');
  await pool.query("update trips set status = 'CANCELLED' where id = $1", [v.tripId]);
  await rejects(setParticipation(ctx, v.tripId, bob.cred, { participation: 'WITHDRAWN' }), 'ERR_STATE');
});
