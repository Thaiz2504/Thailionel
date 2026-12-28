import type { Tx } from '../db.ts';
import { sha256hex, newSecretToken } from '../security/tokens.ts';

export const SESSION_TTL_MS = 90 * 86_400_000;

// BR-07: phiên hết hạn sau 90 ngày không dùng. Chỉ lưu hash của token.
export async function createSession(tx: Tx, memberId: string, now: Date): Promise<string> {
  const token = newSecretToken();
  await tx.query(
    'insert into member_sessions (member_id, token_hash, expires_at, last_used_at) values ($1,$2,$3,$4)',
    [memberId, sha256hex(token), new Date(now.getTime() + SESSION_TTL_MS), now],
  );
  return token;
}
export type SessionRow = {
  id: string;
  member_id: string;
  trip_id: string;
  revoked_at: Date | null;
  expires_at: Date;
  removed_at: Date | null;
  anonymized_at: Date | null;
  is_organizer: boolean;
};
export async function findSession(tx: Tx, token: string): Promise<SessionRow | undefined> {
  return (
    await tx.query<SessionRow>(
      `select s.id, s.member_id, m.trip_id, s.revoked_at, s.expires_at, m.removed_at, m.anonymized_at, m.is_organizer
       from member_sessions s join members m on m.id = s.member_id where s.token_hash = $1`,
      [sha256hex(token)],
    )
  ).rows[0];
}
export async function touchSession(tx: Tx, id: string, now: Date): Promise<void> {
  await tx.query('update member_sessions set last_used_at = $2, expires_at = $3 where id = $1', [
    id,
    now,
    new Date(now.getTime() + SESSION_TTL_MS),
  ]);
}
export async function revokeSessions(tx: Tx, memberId: string, now: Date): Promise<void> {
  await tx.query('update member_sessions set revoked_at = $2 where member_id = $1 and revoked_at is null', [
    memberId,
    now,
  ]);
}
