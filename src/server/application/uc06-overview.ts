import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { getTrip, listTripsOfOrganizer } from '../repositories/trips.ts';
import { resolveActor } from '../auth/resolveActor.ts';
import { isBeforeDeadline, canEditAvailability, isReadOnly } from '../domain/tripState.ts';
import { computeTally, type Tally } from '../repositories/ballots.ts';
import { suggestedDatesSql } from '../repositories/suggested-dates.ts';
import { recentActivity, tripUpdates } from '../repositories/audit.ts';
import { readPlan } from './itinerary.ts';

// UC-06. Chỉ đọc dữ liệu kèo và gia hạn phiên thành viên. Thành viên thường không nhận ngân sách người khác hay ai bầu gì,
// kể cả trong trường ẩn (BR-08, BR-12). Người tổ chức thấy ngân sách và chi tiết phiếu.
export async function getOverview(ctx: Ctx, tripId: string, cred: Credentials) {
  return withTx(
    ctx,
    async (tx) => {
      const now = ctx.now();
      await tx.query('set transaction isolation level repeatable read');
      const trip = await getTrip(tx, tripId);
      if (!trip) throw new AppError(cred.userId ? 'ERR_NOT_FOUND' : 'ERR_UNAUTHENTICATED');
      const actor = await resolveActor(tx, trip, cred, now);
      const org = actor.isOrganizer;

      const members = (
        await tx.query<{
          id: string;
          display_name: string;
          is_organizer: boolean;
          participation: string;
          budget_vnd: number | null;
          recovery_notice_at: Date | null;
          is_active_guest: boolean;
          n_days: number;
        }>(
          `select m.id, m.display_name, m.is_organizer, m.participation, m.budget_vnd, m.recovery_notice_at,
              not m.is_organizer and m.anonymized_at is null as is_active_guest,
              (select count(*)::int from availability a where a.member_id = m.id) as n_days
         from members m where m.trip_id = $1 and m.removed_at is null order by m.created_at, m.id`,
          [trip.id],
        )
      ).rows;
      const days = (
        await tx.query<{ day: string; n: number }>(
          `select a.day, count(*)::int as n from availability a join members m on m.id = a.member_id
        where m.trip_id = $1 and m.removed_at is null and m.anonymized_at is null group by a.day order by a.day`,
          [trip.id],
        )
      ).rows;
      const options = (
        await tx.query<{
          id: string;
          position: number;
          title: string;
          destination: string;
          start_date: string;
          end_date: string;
          est_cost_vnd: number;
          note: string | null;
        }>(
          'select id, position, title, destination, start_date, end_date, est_cost_vnd, note from poll_options where trip_id = $1 order by position',
          [trip.id],
        )
      ).rows;
      const myDays = (
        await tx.query<{ day: string }>('select day from availability where member_id = $1 order by day', [
          actor.memberId,
        ])
      ).rows.map((r) => r.day);
      const myBallot =
        (
          await tx.query<{ none_of_them: boolean; option_ids: string[] }>(
            `select b.none_of_them, coalesce(array_agg(c.option_id) filter (where c.option_id is not null), '{}') as option_ids
         from ballots b left join ballot_choices c on c.member_id = b.member_id where b.member_id = $1 group by b.member_id`,
            [actor.memberId],
          )
        ).rows[0] ?? null;

      // BR-12: thấy số phiếu sau khi đã gửi phiếu, khi hết hạn, hoặc sau khi chốt
      const deadlineOpen = isBeforeDeadline(now, trip.vote_deadline);
      const finished = ['FINALIZED', 'CLOSED'].includes(trip.status);
      const showCounts =
        options.length > 0 &&
        (myBallot !== null || (trip.vote_deadline !== null && !deadlineOpen) || finished);
      let tally: Tally | null = null;
      if (showCounts) {
        tally = await computeTally(
          tx,
          trip.id,
          options.map((o) => o.id),
        );
      }
      let voters: unknown = undefined;
      if (org) {
        voters = (
          await tx.query(
            `select m.id as member_id, b.none_of_them, coalesce(array_agg(c.option_id) filter (where c.option_id is not null), '{}') as option_ids
           from ballots b join members m on m.id = b.member_id left join ballot_choices c on c.member_id = b.member_id
          where m.trip_id = $1 and m.removed_at is null and m.anonymized_at is null group by m.id, b.none_of_them`,
            [trip.id],
          )
        ).rows;
      }

      const me = members.find((m) => m.id === actor.memberId)!;
      const actions = org ? ['VIEW'] : ['VIEW', 'RECOVERY_LINK_SELF', 'ANONYMIZE_SELF'];
      if (canEditAvailability(trip.status)) actions.push('EDIT_AVAILABILITY');
      if (trip.status === 'VOTING' && deadlineOpen) actions.push('VOTE');
      if (trip.status === 'FINALIZED') actions.push('SET_PARTICIPATION');
      if (org && !isReadOnly(trip.status)) actions.push('MANAGE_INVITE', 'ADJUST', 'CLOSE_OR_CANCEL');
      if (org && trip.status === 'COLLECTING') actions.push('OPEN_POLL');
      if (org && trip.status === 'VOTING') actions.push('FINALIZE');
      if (org) actions.push('REMOVE_MEMBER', 'RECOVERY_LINK_OTHERS');

      return {
        serverTime: now.toISOString(),
        trip: {
          id: trip.id,
          name: trip.name,
          status: trip.status,
          version: trip.version,
          windowStart: trip.window_start,
          windowEnd: trip.window_end,
          voteDeadline: trip.vote_deadline,
          confirmDeadline: trip.confirm_deadline,
          finalOptionId: trip.final_option_id,
        },
        role: org ? 'ORGANIZER' : 'MEMBER',
        me: {
          id: me.id,
          participation: me.participation,
          budgetVnd: me.budget_vnd,
          availableDays: myDays,
          ballot: myBallot ? { noneOfThem: myBallot.none_of_them, optionIds: myBallot.option_ids } : null,
          recoveryNotice: me.recovery_notice_at !== null,
        },
        members: members.map((m) => ({
          id: m.id,
          displayName: m.display_name,
          isOrganizer: m.is_organizer,
          participation: m.participation,
          daysDeclared: m.n_days,
          ...(org
            ? { budgetVnd: m.budget_vnd, canRecover: m.is_active_guest, canRemove: m.is_active_guest }
            : {}),
        })),
        ...(actions.includes('OPEN_POLL')
          ? {
              suggestedDates: (
                await tx.query(suggestedDatesSql, [trip.id, trip.window_start, trip.window_end, now])
              ).rows,
            }
          : {}),
        availabilityByDay: days.map((d) => ({ day: d.day, count: d.n })),
        options: options.map((o) => ({
          id: o.id,
          position: o.position,
          title: o.title,
          destination: o.destination,
          startDate: o.start_date,
          endDate: o.end_date,
          estCostVnd: o.est_cost_vnd,
          note: o.note,
        })),
        tally,
        itinerary: trip.final_option_id ? await readPlan(tx, trip.id) : [],
        notifications: await tripUpdates(tx, trip.id, me.id),
        ...(org ? { voters, recentActivity: await recentActivity(tx, trip.id) } : {}),
        allowedActions: actions,
      };
    },
    { serializationRetries: 2 },
  );
}

// UC-06 A1: người tổ chức mở danh sách mọi kèo của mình.
export async function listMyTrips(ctx: Ctx, userId: string) {
  return withTx(ctx, async (tx) =>
    (await listTripsOfOrganizer(tx, userId)).map((t) => ({
      id: t.id,
      name: t.name,
      status: t.status,
      windowStart: t.window_start,
      windowEnd: t.window_end,
    })),
  );
}
