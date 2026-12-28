import type { Tx } from '../db.ts';

export type TripRow = {
  spending_limit_vnd?: number | null;
  id: string;
  organizer_user_id: string | null;
  name: string;
  window_start: string;
  window_end: string;
  status: 'COLLECTING' | 'VOTING' | 'FINALIZED' | 'CLOSED' | 'CANCELLED';
  version: number;
  invite_version: number;
  invite_token_hash: string;
  invite_enabled: boolean;
  vote_deadline: Date | null;
  final_option_id: string | null;
  confirm_deadline: Date | null;
};

export async function lockTrip(tx: Tx, id: string): Promise<TripRow | undefined> {
  return (await tx.query<TripRow>('select * from trips where id = $1 for update', [id])).rows[0];
}
export async function getTrip(tx: Tx, id: string): Promise<TripRow | undefined> {
  return (await tx.query<TripRow>('select * from trips where id = $1', [id])).rows[0];
}
export async function findTripIdByInviteHash(tx: Tx, hash: string): Promise<string | undefined> {
  return (await tx.query<{ id: string }>('select id from trips where invite_token_hash = $1', [hash])).rows[0]
    ?.id;
}
export async function insertTrip(
  tx: Tx,
  t: { id: string; organizerUserId: string; name: string; start: string; end: string; tokenHash: string },
): Promise<void> {
  await tx.query(
    'insert into trips (id, organizer_user_id, name, window_start, window_end, invite_token_hash) values ($1,$2,$3,$4,$5,$6)',
    [t.id, t.organizerUserId, t.name, t.start, t.end, t.tokenHash],
  );
}
export async function setInvite(
  tx: Tx,
  id: string,
  p: { enabled?: boolean; rotate?: { version: number; hash: string } },
): Promise<void> {
  if (p.rotate)
    await tx.query(
      'update trips set invite_version = $2, invite_token_hash = $3, updated_at = now() where id = $1',
      [id, p.rotate.version, p.rotate.hash],
    );
  if (p.enabled !== undefined)
    await tx.query('update trips set invite_enabled = $2, updated_at = now() where id = $1', [id, p.enabled]);
}
export async function listTripsOfOrganizer(tx: Tx, userId: string) {
  return (
    await tx.query<{ id: string; name: string; status: string; window_start: string; window_end: string }>(
      'select id, name, status, window_start, window_end from trips where organizer_user_id = $1 order by created_at desc',
      [userId],
    )
  ).rows;
}

// Mọi đổi trạng thái hoặc nội dung kèo đều tăng version (dùng cho khóa lạc quan ở UC-18).
export async function patchTrip(
  tx: Tx,
  id: string,
  p: {
    status?: TripRow['status'];
    voteDeadline?: Date | null;
    finalOptionId?: string | null;
    confirmDeadline?: Date | null;
  },
): Promise<void> {
  await tx.query(
    `update trips set status = coalesce($2, status),
       vote_deadline = case when $3::boolean then $4 else vote_deadline end,
       final_option_id = case when $5::boolean then $6 else final_option_id end,
       confirm_deadline = case when $7::boolean then $8 else confirm_deadline end,
       version = version + 1, updated_at = now() where id = $1`,
    [
      id,
      p.status ?? null,
      'voteDeadline' in p,
      p.voteDeadline ?? null,
      'finalOptionId' in p,
      p.finalOptionId ?? null,
      'confirmDeadline' in p,
      p.confirmDeadline ?? null,
    ],
  );
}
