import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { isBeforeDeadline, nextStatus } from '../domain/tripState.ts';
import { parseInstant } from '../domain/text.ts';
import { audit } from '../repositories/audit.ts';
import { computeTally } from '../repositories/ballots.ts';
import { patchTrip } from '../repositories/trips.ts';
import { finalizeSchema } from '../../shared/schemas/poll.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { lockAndResolve, requireOrganizer } from './common.ts';

// UC-10: chỉ người tổ chức chốt (BR-13). Phiếu được đếm lại SAU khi khóa kèo nên phiếu gửi đồng thời hoặc
// được tính, hoặc bị từ chối ở UC-09. Chốt sớm hoặc chọn phương án không nhiều phiếu nhất cần cờ xác nhận.
export async function finalizeTrip(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(finalizeSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    requireOrganizer(actor);
    const to = nextStatus(trip.status, 'FINALIZE'); // E3: đã chốt (hoặc không ở VOTING) thì ERR_STATE
    const optionIds = (
      await tx.query<{ id: string }>('select id from poll_options where trip_id = $1 order by position', [
        tripId,
      ])
    ).rows.map((r) => r.id);
    const tally = await computeTally(tx, tripId, optionIds);
    if (tally.total === 0) throw new AppError('ERR_NO_BALLOT'); // E1
    if (!optionIds.includes(body.optionId))
      throw new AppError('ERR_VALIDATION', 'Phương án không thuộc kèo.', { field: 'optionId' });
    const now = ctx.now();
    const confirmDeadline = parseInstant(body.confirmDeadline, 'confirmDeadline');
    if (confirmDeadline.getTime() <= now.getTime())
      throw new AppError('ERR_VALIDATION', 'Hạn xác nhận phải ở tương lai.', { field: 'confirmDeadline' }); // E2
    // Hòa phiếu: mọi phương án đồng đứng đầu đều là "nhiều nhất" (A2)
    const top = Math.max(...Object.values(tally.perOption));
    const reasons: ('EARLY' | 'NOT_TOP')[] = [];
    if (isBeforeDeadline(now, trip.vote_deadline)) reasons.push('EARLY');
    if (tally.perOption[body.optionId]! < top) reasons.push('NOT_TOP');
    const given = new Set(body.confirm ?? []);
    if (reasons.some((r) => !given.has(r)))
      throw new AppError('ERR_CONFIRM_REQUIRED', 'Cần xác nhận thêm.', { reasons, tally });
    await patchTrip(tx, tripId, { status: to, finalOptionId: body.optionId, confirmDeadline });
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'TRIP_FINALIZED',
      entityType: 'trip',
      entityId: tripId,
      meta: {
        optionId: body.optionId,
        confirmedReasons: reasons,
        confirmDeadline: confirmDeadline.toISOString(),
      },
    });
    return { status: to, finalOptionId: body.optionId, confirmDeadline: confirmDeadline.toISOString() };
  });
}
