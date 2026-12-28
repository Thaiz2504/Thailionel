import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { nextStatus, type TripCommand } from '../domain/tripState.ts';
import { audit } from '../repositories/audit.ts';
import { loadLedger } from '../repositories/ledger.ts';
import { patchTrip } from '../repositories/trips.ts';
import { unsettledSchema } from '../../shared/schemas/lifecycle.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { lockAndResolve, requireOrganizer } from './common.ts';

async function finish(
  ctx: Ctx,
  tripId: string,
  cred: Credentials,
  input: unknown,
  command: Extract<TripCommand, 'CLOSE' | 'CANCEL'>,
) {
  const body = parse(unsettledSchema, input ?? {});
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    requireOrganizer(actor);
    const to = nextStatus(trip.status, command); // E1
    const unsettled = (await loadLedger(tx, tripId)).open;
    if (unsettled && !body.confirm?.includes('UNSETTLED'))
      throw new AppError('ERR_CONFIRM_REQUIRED', 'Còn số dư hoặc khoản đang chờ.', {
        reasons: ['UNSETTLED'],
      });
    await patchTrip(tx, tripId, { status: to }); // việc chặn tham gia do trạng thái kèo quyết định, không cần đổi link
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: command === 'CLOSE' ? 'TRIP_CLOSED' : 'TRIP_CANCELLED',
      entityType: 'trip',
      entityId: tripId,
      meta: { unsettled },
    });
    return { status: to };
  });
}
// UC-16: đóng từ FINALIZED; hủy từ COLLECTING, VOTING, FINALIZED (BR-22).
export const closeTrip = (ctx: Ctx, tripId: string, cred: Credentials, input?: unknown) =>
  finish(ctx, tripId, cred, input, 'CLOSE');
export const cancelTrip = (ctx: Ctx, tripId: string, cred: Credentials, input?: unknown) =>
  finish(ctx, tripId, cred, input, 'CANCEL');
