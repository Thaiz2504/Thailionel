import type { Tx } from '../db.ts';
import { AppError } from '../errors.ts';
import type { Credentials } from '../ctx.ts';
import type { TripRow } from '../repositories/trips.ts';
import { getOrganizerMember } from '../repositories/members.ts';
import { findSession, touchSession } from '../repositories/sessions.ts';

export type Actor = { memberId: string; tripId: string; isOrganizer: boolean };

// Gọi SAU khi đã khóa dòng kèo (BR-27): đọc lại phiên và hồ sơ, không dùng bản đọc trước đó.
// Danh tính tổ chức được ưu tiên cho kèo của họ. Không có phiên hợp lệ: 401. Có danh tính nhưng ngoài kèo: 404.
export async function tryResolveActor(
  tx: Tx,
  trip: TripRow,
  cred: Credentials,
  now: Date,
): Promise<Actor | null> {
  if (cred.userId && trip.organizer_user_id === cred.userId) {
    const org = await getOrganizerMember(tx, trip.id);
    if (org && org.removed_at === null && org.anonymized_at === null)
      return { memberId: org.id, tripId: trip.id, isOrganizer: true };
  }
  if (cred.sessionToken) {
    const s = await findSession(tx, cred.sessionToken);
    const valid =
      s &&
      s.revoked_at === null &&
      s.expires_at.getTime() > now.getTime() &&
      s.removed_at === null &&
      s.anonymized_at === null;
    if (valid) {
      if (s.trip_id !== trip.id) return null;
      await touchSession(tx, s.id, now);
      return { memberId: s.member_id, tripId: trip.id, isOrganizer: s.is_organizer };
    }
  }
  return null;
}

export async function resolveActor(tx: Tx, trip: TripRow, cred: Credentials, now: Date): Promise<Actor> {
  const a = await tryResolveActor(tx, trip, cred, now);
  if (a) return a;
  if (cred.userId) throw new AppError('ERR_NOT_FOUND'); // đã đăng nhập nhưng không thuộc kèo: không lộ sự tồn tại
  throw new AppError('ERR_UNAUTHENTICATED');
}
