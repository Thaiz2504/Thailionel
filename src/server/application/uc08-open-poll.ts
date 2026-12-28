import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { nextStatus } from '../domain/tripState.ts';
import { isDate } from '../domain/window.ts';
import { cleanText, intInRange, parseInstant, validateVoteDeadline } from '../domain/text.ts';
import { audit } from '../repositories/audit.ts';
import { patchTrip } from '../repositories/trips.ts';
import { openPollSchema } from '../../shared/schemas/poll.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { lockAndResolve, requireOrganizer } from './common.ts';

// UC-08: người tổ chức mở bình chọn với 2–3 phương án và hạn bầu (BR-10). Phương án không sửa được sau khi mở.
export async function openPoll(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const body = parse(openPollSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    requireOrganizer(actor);
    const to = nextStatus(trip.status, 'OPEN_POLL'); // E2: mở ở tab khác rồi thì ERR_STATE
    const now = ctx.now();
    const deadline = parseInstant(body.voteDeadline, 'voteDeadline');
    validateVoteDeadline(deadline, now);
    const options = body.options.map((o, i) => {
      const f = (k: string) => `options[${i}].${k}`;
      if (
        !isDate(o.startDate) ||
        !isDate(o.endDate) ||
        o.startDate > o.endDate ||
        o.startDate < trip.window_start ||
        o.endDate > trip.window_end
      )
        throw new AppError('ERR_VALIDATION', 'Ngày của phương án phải nằm trong khung và đúng thứ tự.', {
          field: f('dates'),
        });
      const note = o.note == null || o.note.trim() === '' ? null : cleanText(o.note, f('note'), 1, 500);
      return {
        title: cleanText(o.title, f('title'), 1, 80),
        destination: cleanText(o.destination, f('destination'), 1, 120),
        start: o.startDate,
        end: o.endDate,
        cost: intInRange(o.estCostVnd, f('estCostVnd'), 0, 1_000_000_000),
        note,
      };
    });
    const ids: string[] = [];
    for (const [i, o] of options.entries()) {
      ids.push(
        (
          await tx.query<{ id: string }>(
            'insert into poll_options (trip_id, position, title, destination, start_date, end_date, est_cost_vnd, note) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id',
            [tripId, i + 1, o.title, o.destination, o.start, o.end, o.cost, o.note],
          )
        ).rows[0]!.id,
      );
    }
    await patchTrip(tx, tripId, { status: to, voteDeadline: deadline });
    // A1: chưa ai khai ngày vẫn được mở, kèm cảnh báo
    const declared = (
      await tx.query<{ n: number }>(
        `select count(*)::int n from availability a join members m on m.id = a.member_id where m.trip_id = $1 and m.removed_at is null and m.anonymized_at is null`,
        [tripId],
      )
    ).rows[0]!.n;
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'POLL_OPENED',
      entityType: 'trip',
      entityId: tripId,
      meta: { optionCount: options.length, voteDeadline: deadline.toISOString() },
    });
    return {
      status: to,
      voteDeadline: deadline.toISOString(),
      optionIds: ids,
      warnings: declared === 0 ? ['NO_AVAILABILITY'] : [],
    };
  });
}
