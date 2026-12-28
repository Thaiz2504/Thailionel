import type { Ctx, Credentials } from '../ctx.ts';
import { withTx, type Tx } from '../db.ts';
import { AppError } from '../errors.ts';
import { isBeforeDeadline, isReadOnly, nextStatus } from '../domain/tripState.ts';
import { parseInstant, validateVoteDeadline } from '../domain/text.ts';
import { validateTripName } from '../domain/names.ts';
import { audit } from '../repositories/audit.ts';
import { computeTally } from '../repositories/ballots.ts';
import { patchTrip, type TripRow } from '../repositories/trips.ts';
import {
  cancelPollSchema,
  extendConfirmSchema,
  extendVoteSchema,
  renameSchema,
} from '../../shared/schemas/lifecycle.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { lockAndResolve, requireOrganizer } from './common.ts';

async function adjustable(ctx: Ctx, tx: Tx, tripId: string, cred: Credentials) {
  const r = await lockAndResolve(ctx, tx, tripId, cred);
  requireOrganizer(r.actor);
  if (isReadOnly(r.trip.status)) throw new AppError('ERR_STATE'); // BR-28: kèo chưa CLOSED hay CANCELLED
  return r;
}
const checkVersion = (trip: TripRow, v: number) => {
  if (trip.version !== v) throw new AppError('ERR_VERSION', 'Kèo đã được sửa ở nơi khác.');
};

// UC-18 luồng chính: đổi tên kèo (BR-02, BR-28), gửi kèm version.
export async function renameTrip(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(renameSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await adjustable(ctx, tx, tripId, cred);
    checkVersion(trip, body.version); // E1
    const name = validateTripName(body.name);
    await tx.query('update trips set name = $2, version = version + 1, updated_at = now() where id = $1', [
      tripId,
      name,
    ]);
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'TRIP_RENAMED',
      entityType: 'trip',
      entityId: tripId,
    });
    return { name, version: trip.version + 1 };
  });
}

// A1: gia hạn bầu khi VOTING; hạn mới sau hạn cũ, cách hiện tại 10 phút đến 30 ngày; làm được cả khi đã hết hạn.
export async function extendVoteDeadline(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(extendVoteSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await adjustable(ctx, tx, tripId, cred);
    if (trip.status !== 'VOTING') throw new AppError('ERR_STATE');
    const d = parseInstant(body.voteDeadline, 'voteDeadline');
    validateVoteDeadline(d, ctx.now());
    if (!trip.vote_deadline || d.getTime() <= trip.vote_deadline.getTime())
      throw new AppError('ERR_VALIDATION', 'Hạn mới phải sau hạn cũ.', { field: 'voteDeadline' }); // E3
    await patchTrip(tx, tripId, { voteDeadline: d });
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'VOTE_DEADLINE_EXTENDED',
      entityType: 'trip',
      entityId: tripId,
      meta: { voteDeadline: d.toISOString() },
    });
    return { voteDeadline: d.toISOString() };
  });
}

// A2: gia hạn xác nhận khi FINALIZED; hạn mới sau hạn cũ và ở tương lai. Cho phép vào lại sau khi hết hạn (UC-11).
export async function extendConfirmDeadline(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(extendConfirmSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await adjustable(ctx, tx, tripId, cred);
    if (trip.status !== 'FINALIZED') throw new AppError('ERR_STATE');
    const d = parseInstant(body.confirmDeadline, 'confirmDeadline');
    if (
      !isBeforeDeadline(ctx.now(), d) ||
      !trip.confirm_deadline ||
      d.getTime() <= trip.confirm_deadline.getTime()
    )
      throw new AppError('ERR_VALIDATION', 'Hạn mới phải sau hạn cũ và ở tương lai.', {
        field: 'confirmDeadline',
      });
    await patchTrip(tx, tripId, { confirmDeadline: d });
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'CONFIRM_DEADLINE_EXTENDED',
      entityType: 'trip',
      entityId: tripId,
      meta: { confirmDeadline: d.toISOString() },
    });
    return { confirmDeadline: d.toISOString() };
  });
}

// A3: hủy vòng bầu khi VOTING và không có phiếu hợp lệ. Xóa phương án, hạn bầu và mọi phiếu (khi đó đều không hợp lệ), về COLLECTING.
export async function cancelPoll(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(cancelPollSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await adjustable(ctx, tx, tripId, cred);
    const to = nextStatus(trip.status, 'CANCEL_POLL'); // chỉ VOTING mới hủy được
    checkVersion(trip, body.version); // E1
    const optionIds = (
      await tx.query<{ id: string }>('select id from poll_options where trip_id = $1', [tripId])
    ).rows.map((r) => r.id);
    if ((await computeTally(tx, tripId, optionIds)).total > 0)
      throw new AppError('ERR_HAS_BALLOTS', 'Đã có phiếu hợp lệ.'); // E2
    await tx.query('delete from ballots where member_id in (select id from members where trip_id = $1)', [
      tripId,
    ]);
    await tx.query('delete from poll_options where trip_id = $1', [tripId]);
    await patchTrip(tx, tripId, { status: to, voteDeadline: null });
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'POLL_CANCELLED',
      entityType: 'trip',
      entityId: tripId,
    });
    return { status: to, version: trip.version + 1 };
  });
}
