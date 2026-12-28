import type { Tx } from '../db.ts';

export type Tally = { perOption: Record<string, number>; none: number; total: number };

// BR-13: chỉ phiếu của thành viên chưa bị gỡ hay ẩn danh được đếm. Một nguồn duy nhất cho UC-06, UC-09, UC-10.
export async function computeTally(tx: Tx, tripId: string, optionIds: string[]): Promise<Tally> {
  const rows = (
    await tx.query<{ option_id: string; n: number }>(
      `select c.option_id, count(*)::int as n from ballot_choices c join members m on m.id = c.member_id
      where m.trip_id = $1 and m.removed_at is null and m.anonymized_at is null group by c.option_id`,
      [tripId],
    )
  ).rows;
  const meta = (
    await tx.query<{ none: number; total: number }>(
      `select count(*) filter (where b.none_of_them)::int as none, count(*)::int as total from ballots b join members m on m.id = b.member_id
      where m.trip_id = $1 and m.removed_at is null and m.anonymized_at is null`,
      [tripId],
    )
  ).rows[0]!;
  return {
    perOption: Object.fromEntries(optionIds.map((id) => [id, rows.find((r) => r.option_id === id)?.n ?? 0])),
    none: meta.none,
    total: meta.total,
  };
}
