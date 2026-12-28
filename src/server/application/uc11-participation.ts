import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { isBeforeDeadline } from '../domain/tripState.ts';
import { audit } from '../repositories/audit.ts';
import { participationSchema } from '../../shared/schemas/poll.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { lockAndResolve } from './common.ts';

// UC-11: xác nhận tham gia hoặc rút (BR-14). Rút được cả sau hạn; vào lại chỉ trước hạn xác nhận.
export async function setParticipation(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(participationSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (trip.status !== 'FINALIZED') throw new AppError('ERR_STATE'); // E2
    const cur = (
      await tx.query<{ participation: string }>('select participation from members where id = $1', [
        actor.memberId,
      ])
    ).rows[0]!.participation;
    if (cur !== body.participation) {
      // A3 được xét trước E1: gửi lại trạng thái đang có thì thành công, không ghi nhật ký
      if (body.participation === 'JOINED' && !isBeforeDeadline(ctx.now(), trip.confirm_deadline))
        throw new AppError('ERR_DEADLINE_PASSED'); // E1
      await tx.query('update members set participation = $2 where id = $1', [
        actor.memberId,
        body.participation,
      ]);
      await audit(tx, {
        tripId,
        actorMemberId: actor.memberId,
        action: 'PARTICIPATION_SET',
        entityType: 'member',
        entityId: actor.memberId,
        meta: { from: cur, to: body.participation },
      });
    }
    const going = (
      await tx.query<{ id: string; display_name: string }>(
        `select id, display_name from members where trip_id = $1 and participation = 'JOINED' and removed_at is null and anonymized_at is null order by created_at, id`,
        [tripId],
      )
    ).rows;
    return {
      participation: body.participation,
      going: going.map((m) => ({ id: m.id, displayName: m.display_name })),
    };
  });
}
