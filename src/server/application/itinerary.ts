import { z } from 'zod';
import type { Ctx, Credentials } from '../ctx.ts';
import { withTx, type Tx } from '../db.ts';
import { AppError } from '../errors.ts';
import { lockAndResolve, requireOrganizer } from './common.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { audit } from '../repositories/audit.ts';

const key = { id: z.uuid(), version: z.number().int().positive() };
const activity = {
  day: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  title: z.string().trim().min(1).max(100),
  place: z.string().trim().min(1).max(180),
};
const change = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('add'), ...activity }),
  z.strictObject({ action: z.literal('edit'), ...key, ...activity }),
  z.strictObject({ action: z.literal('remove'), ...key }),
]);
export type Activity = z.infer<typeof change> & { action: 'edit' };
export type Stop = Omit<Activity, 'action'>;

export async function readPlan(tx: Tx, tripId: string) {
  return (
    await tx.query<Stop>(
      'select id, day::text, starts_at as "time", title, place, version from trip_activities where trip_id=$1 order by day,starts_at,id',
      [tripId],
    )
  ).rows;
}
export async function changePlan(ctx: Ctx, tripId: string, cred: Credentials, input: unknown) {
  const item = parse(change, input);
  return withTx(ctx, async (tx) => {
    const { actor, trip } = await lockAndResolve(ctx, tx, tripId, cred);
    requireOrganizer(actor);
    if (trip.status !== 'FINALIZED' || !trip.final_option_id)
      throw new AppError('ERR_STATE', 'Chỉ chỉnh được lịch trình khi kèo đã chốt và còn mở.');
    if (item.action !== 'remove') {
      const valid = await tx.query(
        'select 1 from poll_options where trip_id=$1 and id=$2 and $3::date between start_date and end_date',
        [tripId, trip.final_option_id, item.day],
      );
      if (!valid.rowCount) throw new AppError('ERR_VALIDATION', 'Ngày hoạt động nằm ngoài chuyến đi.');
    }
    if (item.action === 'add') {
      const added = await tx.query(
        'insert into trip_activities(trip_id,day,starts_at,title,place) select $1,$2,$3,$4,$5 where (select count(*) from trip_activities where trip_id=$1::uuid)<200',
        [tripId, item.day, item.time, item.title, item.place],
      );
      if (!added.rowCount) throw new AppError('ERR_VALIDATION', 'Lịch trình đã có 200 hoạt động.');
    } else {
      const args = [tripId, item.id, item.version];
      const changed =
        item.action === 'remove'
          ? await tx.query('delete from trip_activities where trip_id=$1 and id=$2 and version=$3', args)
          : await tx.query(
              'update trip_activities set day=$4,starts_at=$5,title=$6,place=$7,version=version+1 where trip_id=$1 and id=$2 and version=$3',
              [...args, item.day, item.time, item.title, item.place],
            );
      if (!changed.rowCount)
        throw new AppError('ERR_VERSION', 'Hoạt động đã thay đổi. Hãy mở lại để chỉnh sửa.');
    }
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'ITINERARY_UPDATED',
      entityType: 'trip',
    });
    return { done: true };
  });
}
