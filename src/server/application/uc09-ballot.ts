import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { isBeforeDeadline } from '../domain/tripState.ts';
import { audit } from '../repositories/audit.ts';
import { computeTally } from '../repositories/ballots.ts';
import { ballotSchema } from '../../shared/schemas/poll.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { lockAndResolve } from './common.ts';

// UC-09: mỗi người một phiếu; gửi lại thay phiếu cũ (BR-11). Giờ so với hạn là giờ máy chủ, không phải giờ điện thoại.
export async function submitBallot(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(ballotSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (trip.status !== 'VOTING') throw new AppError('ERR_STATE'); // E3
    if (!isBeforeDeadline(ctx.now(), trip.vote_deadline)) throw new AppError('ERR_DEADLINE_PASSED'); // E2: đúng thời điểm hạn cũng bị từ chối
    const ids = [...new Set(body.optionIds)];
    // E1: phiếu rỗng mà không chọn "không đi được phương án nào", hoặc vừa chọn vừa chọn phương án
    if (body.noneOfThem ? ids.length > 0 : ids.length === 0)
      throw new AppError('ERR_VALIDATION', 'Phiếu không hợp lệ.', { field: 'optionIds' });
    const options = (
      await tx.query<{ id: string }>('select id from poll_options where trip_id = $1', [tripId])
    ).rows.map((r) => r.id);
    if (ids.some((id) => !options.includes(id)))
      throw new AppError('ERR_VALIDATION', 'Phương án không thuộc kèo.', { field: 'optionIds' });
    await tx.query(
      'insert into ballots (member_id, none_of_them, updated_at) values ($1,$2,$3) on conflict (member_id) do update set none_of_them = excluded.none_of_them, updated_at = excluded.updated_at',
      [actor.memberId, body.noneOfThem, ctx.now()],
    );
    await tx.query('delete from ballot_choices where member_id = $1', [actor.memberId]);
    if (ids.length > 0)
      await tx.query('insert into ballot_choices (member_id, option_id) select $1, unnest($2::uuid[])', [
        actor.memberId,
        ids,
      ]);
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'BALLOT_SUBMITTED',
      entityType: 'ballot',
      entityId: actor.memberId,
      meta: { choiceCount: ids.length, noneOfThem: body.noneOfThem },
    });
    return { tally: await computeTally(tx, tripId, options) }; // người vừa gửi phiếu được xem số phiếu (BR-12)
  });
}
