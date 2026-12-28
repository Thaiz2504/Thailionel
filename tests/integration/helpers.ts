import { randomUUID } from 'node:crypto';
import pg from 'pg';
import type { Ctx } from '../../src/server/ctx.ts';
import { AppError, type ErrorCode } from '../../src/server/errors.ts';
import { createTrip } from '../../src/server/application/uc02-create-trip.ts';
import { getInvite } from '../../src/server/application/uc03-invite.ts';
import { joinTrip } from '../../src/server/application/uc04-join.ts';
import assert from 'node:assert/strict';

export const pool = new pg.Pool({ max: 20 }); // PGHOST... do with-pg.sh đặt
export const clock = { t: new Date('2026-12-02T03:00:00Z') };
export const ctx: Ctx = { pool, now: () => clock.t, inviteSecret: 'test-secret' };
export const uuid = (): string => randomUUID();

export async function rejects(p: Promise<unknown>, code: ErrorCode): Promise<void> {
  await assert.rejects(p, (e: unknown) => {
    assert.ok(e instanceof AppError, String(e));
    assert.equal((e as AppError).code, code);
    return true;
  });
}

export async function newTrip(name = 'Đà Lạt', organizer = 'An') {
  const userId = uuid();
  const { tripId } = await createTrip(ctx, {
    userId,
    idempotencyKey: uuid(),
    body: { name, displayName: organizer, windowStart: '2026-12-10', windowEnd: '2026-12-14' },
  });
  const inv = await getInvite(ctx, tripId, { userId });
  return { userId, tripId, token: inv.token };
}
export async function join(token: string, displayName: string) {
  return joinTrip(ctx, { token, idempotencyKey: uuid(), body: { displayName, consent: true } });
}

import { openPoll } from '../../src/server/application/uc08-open-poll.ts';
import { finalizeTrip } from '../../src/server/application/uc10-finalize.ts';
import { submitBallot } from '../../src/server/application/uc09-ballot.ts';

export const iso = (ms: number): string => new Date(clock.t.getTime() + ms).toISOString();
export const H = 3_600_000,
  D = 86_400_000;
export const opt = (n: number, o: object = {}) => ({
  title: 'PA ' + n,
  destination: 'Nơi ' + n,
  startDate: '2026-12-10',
  endDate: '2026-12-12',
  estCostVnd: 1_000_000 * n,
  ...o,
});

// Kèo đang VOTING: người tổ chức + các thành viên, 3 phương án, hạn bầu sau 1 ngày.
export async function votingTrip(names: string[] = ['Bình', 'Cúc']) {
  const t = await newTrip();
  const members: { name: string; memberId: string; cred: { sessionToken: string } }[] = [];
  for (const n of names) {
    const j = await join(t.token, n);
    members.push({ name: n, memberId: j.memberId, cred: { sessionToken: j.sessionToken! } });
  }
  const poll = await openPoll(
    ctx,
    t.tripId,
    { userId: t.userId },
    { options: [opt(1), opt(2), opt(3)], voteDeadline: iso(D) },
  );
  return { ...t, members, optionIds: poll.optionIds, org: { userId: t.userId } };
}
export const vote = (tripId: string, cred: object, optionIds: string[], noneOfThem = false) =>
  submitBallot(ctx, tripId, cred, { optionIds, noneOfThem });
export const finalize = (tripId: string, cred: object, optionId: string, extra: object = {}) =>
  finalizeTrip(ctx, tripId, cred, { optionId, confirmDeadline: iso(2 * D), ...extra });

// Dựng sổ cân bằng cho các ca kiểm thử vòng đời, kể cả ở trạng thái không cho nhập chi phí.
export async function addExpense(
  tripId: string,
  payerId: string,
  shares: Record<string, number>,
): Promise<void> {
  const amount = Object.values(shares).reduce((a, b) => a + b, 0);
  const id = (
    await pool.query(
      "insert into expenses (trip_id, payer_member_id, amount_vnd, description, spent_on, created_by_member_id) values ($1,$2,$3,'Ăn tối','2026-12-10',$2) returning id",
      [tripId, payerId, amount],
    )
  ).rows[0].id;
  for (const [m, v] of Object.entries(shares))
    await pool.query('insert into expense_shares (expense_id, member_id, share_vnd) values ($1,$2,$3)', [
      id,
      m,
      v,
    ]);
}
export async function settle(
  tripId: string,
  from: string,
  to: string,
  amount: number,
  status = 'PENDING',
): Promise<string> {
  return (
    await pool.query(
      'insert into settlements (trip_id, from_member_id, to_member_id, amount_vnd, status) values ($1,$2,$3,$4,$5) returning id',
      [tripId, from, to, amount, status],
    )
  ).rows[0].id;
}
export const orgMemberId = async (tripId: string): Promise<string> =>
  (await pool.query('select id from members where trip_id = $1 and is_organizer', [tripId])).rows[0].id;

// Kèo đã chốt (FINALIZED), hạn xác nhận sau 2 ngày.
export async function finalizedTrip(names: string[] = ['Bình', 'Cúc']) {
  const v = await votingTrip(names);
  await vote(v.tripId, v.members[0]!.cred, [v.optionIds[0]!]);
  await finalize(v.tripId, v.org, v.optionIds[0]!, { confirm: ['EARLY'] });
  return v;
}
