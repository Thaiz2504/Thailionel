import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { canEditAvailability } from '../domain/tripState.ts';
import { isDate } from '../domain/window.ts';
import { intInRange } from '../domain/text.ts';
import { audit } from '../repositories/audit.ts';
import { availabilitySchema } from '../../shared/schemas/poll.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { lockAndResolve } from './common.ts';

// UC-07: thay toàn bộ ngày rảnh và ngân sách của chính người gọi (BR-09). Danh sách rỗng = không rảnh ngày nào.
export async function setAvailability(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(availabilitySchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (!canEditAvailability(trip.status)) throw new AppError('ERR_STATE'); // E2: hết hạn bầu không khóa UC-07
    for (const d of body.days) {
      if (!isDate(d) || d < trip.window_start || d > trip.window_end)
        throw new AppError('ERR_VALIDATION', 'Ngày nằm ngoài khung của kèo.', { field: 'days' }); // E1
    }
    const budget = body.budgetVnd === null ? null : intInRange(body.budgetVnd, 'budgetVnd', 1, 1_000_000_000);
    const days = [...new Set(body.days)].sort();
    await tx.query('delete from availability where member_id = $1', [actor.memberId]);
    if (days.length > 0)
      await tx.query('insert into availability (member_id, day) select $1, unnest($2::date[])', [
        actor.memberId,
        days,
      ]);
    const now = ctx.now();
    await tx.query('update members set budget_vnd = $2, availability_updated_at = $3 where id = $1', [
      actor.memberId,
      budget,
      now,
    ]);
    // BR-25: nhật ký không chứa ngân sách
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'AVAILABILITY_SET',
      entityType: 'member',
      entityId: actor.memberId,
      meta: { dayCount: days.length, budgetSet: budget !== null },
    });
    return { days, budgetVnd: budget, updatedAt: now.toISOString() };
  });
}
