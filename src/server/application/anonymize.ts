import type { Tx } from '../db.ts';
import { deleteKeysOfMember } from '../repositories/idempotency.ts';
import { eraseFinance } from './finance.ts';
import type { TripRow } from '../repositories/trips.ts';

// BR-26: ẩn danh một hồ sơ trong một kèo. Gọi trong giao dịch đã khóa dòng kèo. Giữ số tiền và lịch sử khoản chi.
export async function anonymizeMember(tx: Tx, trip: TripRow, memberId: string, now: Date): Promise<void> {
  const n = (
    await tx.query<{ n: number }>(
      'select coalesce(max(anon_no), 0)::int + 1 as n from members where trip_id = $1',
      [trip.id],
    )
  ).rows[0]!.n;
  await tx.query(
    `update members set display_name = 'Thành viên ẩn danh ' || ($2::int)::text, name_key = 'anon:' || id::text, user_id = null,
            budget_vnd = null, availability_updated_at = null, recovery_notice_at = null, anonymized_at = $3, anon_no = $2::int,
            participation = case when $4 then 'WITHDRAWN' else participation end
      where id = $1`,
    [memberId, n, now, trip.status === 'FINALIZED'],
  );
  await tx.query('delete from availability where member_id = $1', [memberId]);
  await eraseFinance(tx, memberId);
  await tx.query('delete from ballots where member_id = $1', [memberId]); // ballot_choices xóa theo
  await tx.query('delete from member_sessions where member_id = $1', [memberId]);
  await tx.query('delete from recovery_links where member_id = $1', [memberId]);
  await deleteKeysOfMember(tx, memberId); // gồm cả dữ liệu phản hồi đã lưu cho BR-24
  await tx.query(
    `update settlements set status = 'CANCELLED', resolved_at = $2 where trip_id = $1 and status = 'PENDING' and (from_member_id = $3 or to_member_id = $3)`,
    [trip.id, now, memberId],
  );
  // xóa tên khỏi nhật ký: chỉ cột meta được phép sửa (trigger audit_logs_guard)
  await tx.query(
    `update audit_logs set meta = meta - 'displayName' - 'name' - 'email' where trip_id = $1 and (actor_member_id = $2 or entity_id = $2::text)`,
    [trip.id, memberId],
  );
}
