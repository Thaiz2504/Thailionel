import type { Tx } from '../db.ts';

export type MemberRow = {
  id: string;
  trip_id: string;
  user_id: string | null;
  is_organizer: boolean;
  display_name: string;
  name_key: string;
  budget_vnd: number | null;
  participation: 'PENDING' | 'JOINED' | 'WITHDRAWN';
  removed_at: Date | null;
  anonymized_at: Date | null;
  recovery_notice_at: Date | null;
};
export const isLive = (m: Pick<MemberRow, 'removed_at' | 'anonymized_at'>): boolean =>
  m.removed_at === null && m.anonymized_at === null;

export async function insertMember(
  tx: Tx,
  m: {
    tripId: string;
    userId: string | null;
    isOrganizer: boolean;
    displayName: string;
    nameKey: string;
    consentAt: Date;
  },
): Promise<string> {
  return (
    await tx.query<{ id: string }>(
      'insert into members (trip_id, user_id, is_organizer, display_name, name_key, consent_at) values ($1,$2,$3,$4,$5,$6) returning id',
      [m.tripId, m.userId, m.isOrganizer, m.displayName, m.nameKey, m.consentAt],
    )
  ).rows[0]!.id;
}
export async function getMember(tx: Tx, tripId: string, memberId: string): Promise<MemberRow | undefined> {
  return (
    await tx.query<MemberRow>('select * from members where id = $1 and trip_id = $2', [memberId, tripId])
  ).rows[0];
}
export async function getOrganizerMember(tx: Tx, tripId: string): Promise<MemberRow | undefined> {
  return (await tx.query<MemberRow>('select * from members where trip_id = $1 and is_organizer', [tripId]))
    .rows[0];
}
export async function countLive(tx: Tx, tripId: string): Promise<number> {
  return (
    await tx.query<{ n: number }>(
      'select count(*)::int as n from members where trip_id = $1 and removed_at is null and anonymized_at is null',
      [tripId],
    )
  ).rows[0]!.n;
}
export async function nameTaken(tx: Tx, tripId: string, key: string): Promise<boolean> {
  return (
    ((
      await tx.query(
        'select 1 from members where trip_id = $1 and name_key = $2 and removed_at is null and anonymized_at is null',
        [tripId, key],
      )
    ).rowCount ?? 0) > 0
  );
}
export async function setNotice(tx: Tx, memberId: string, on: boolean): Promise<void> {
  await tx.query(
    'update members set recovery_notice_at = case when $2 then now() else null end where id = $1',
    [memberId, on],
  );
}
