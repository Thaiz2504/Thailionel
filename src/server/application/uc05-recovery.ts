import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { newSecretToken, sha256hex } from '../security/tokens.ts';
import { lockTrip } from '../repositories/trips.ts';
import { getMember, isLive, setNotice } from '../repositories/members.ts';
import { createSession, revokeSessions } from '../repositories/sessions.ts';
import { deleteJoinKeysOfMember } from '../repositories/idempotency.ts';
import { resolveActor } from '../auth/resolveActor.ts';
import { missingTrip } from './common.ts';
import { audit } from '../repositories/audit.ts';

const LINK_TTL_MS = 7 * 86_400_000;

// UC-05, phần tạo link. Người tạo là chính thành viên hoặc người tổ chức. Không có link cho hồ sơ người tổ chức (BR-07).
export async function createRecoveryLink(
  ctx: Ctx,
  input: { tripId: string; targetMemberId: string; cred: Credentials; requestId?: string },
): Promise<{ token: string; expiresAt: Date }> {
  const now = ctx.now();
  return withTx(ctx, async (tx) => {
    const trip = await lockTrip(tx, input.tripId);
    if (!trip) throw missingTrip(input.cred);
    const actor = await resolveActor(tx, trip, input.cred, now);
    const target = await getMember(tx, trip.id, input.targetMemberId);
    if (!target) throw new AppError('ERR_NOT_FOUND');
    if (!actor.isOrganizer && actor.memberId !== target.id) throw new AppError('ERR_FORBIDDEN');
    if (target.is_organizer)
      throw new AppError('ERR_FORBIDDEN', 'Không có link khôi phục cho hồ sơ người tổ chức.');
    if (!isLive(target)) throw new AppError('ERR_NOT_FOUND');

    await tx.query(
      'update recovery_links set revoked_at = $2 where member_id = $1 and used_at is null and revoked_at is null',
      [target.id, now],
    ); // link mới thay link cũ
    const token = newSecretToken();
    const expiresAt = new Date(now.getTime() + LINK_TTL_MS);
    await tx.query(
      'insert into recovery_links (member_id, token_hash, created_by_member_id, expires_at) values ($1,$2,$3,$4)',
      [target.id, sha256hex(token), actor.memberId, expiresAt],
    );
    await deleteJoinKeysOfMember(tx, trip.id, target.id);
    const byOrganizer = actor.isOrganizer && actor.memberId !== target.id;
    if (byOrganizer) {
      // BR-07: thu hồi mọi phiên cũ, đặt cờ thông báo
      await revokeSessions(tx, target.id, now);
      await setNotice(tx, target.id, true);
    }
    await audit(tx, {
      tripId: trip.id,
      actorMemberId: actor.memberId,
      action: 'RECOVERY_LINK_CREATED',
      entityType: 'member',
      entityId: target.id,
      requestId: input.requestId,
      meta: { byOrganizer },
    });
    return { token, expiresAt };
  });
}

// UC-05, phần dùng link. Đánh dấu đã dùng bằng một lệnh cập nhật có điều kiện: hai lần dùng đồng thời chỉ một lần thành công.
export async function redeemRecoveryLink(
  ctx: Ctx,
  input: { token: string; requestId?: string },
): Promise<{ tripId: string; memberId: string; sessionToken: string; notice: boolean }> {
  const now = ctx.now();
  const hash = sha256hex(input.token);
  return withTx(ctx, async (tx) => {
    const found = (
      await tx.query<{ trip_id: string }>(
        'select m.trip_id from recovery_links l join members m on m.id = l.member_id where l.token_hash = $1',
        [hash],
      )
    ).rows[0];
    if (!found) throw new AppError('ERR_RECOVERY_INVALID');
    const trip = await lockTrip(tx, found.trip_id);
    if (!trip) throw new AppError('ERR_RECOVERY_INVALID');
    const upd = await tx.query<{ member_id: string }>(
      'update recovery_links set used_at = $2 where token_hash = $1 and used_at is null and revoked_at is null and expires_at > $2 returning member_id',
      [hash, now],
    );
    const row = upd.rows[0];
    if (!row) throw new AppError('ERR_RECOVERY_INVALID');
    const m = await getMember(tx, trip.id, row.member_id);
    if (!m || !isLive(m) || m.is_organizer) throw new AppError('ERR_RECOVERY_INVALID'); // đích không còn hợp lệ: hoàn tác việc đánh dấu
    const sessionToken = await createSession(tx, m.id, now);
    await audit(tx, {
      tripId: trip.id,
      actorMemberId: m.id,
      action: 'RECOVERY_REDEEMED',
      entityType: 'member',
      entityId: m.id,
      requestId: input.requestId,
    });
    return { tripId: trip.id, memberId: m.id, sessionToken, notice: m.recovery_notice_at !== null };
  });
}

export async function dismissRecoveryNotice(ctx: Ctx, tripId: string, cred: Credentials): Promise<void> {
  await withTx(ctx, async (tx) => {
    const trip = await lockTrip(tx, tripId);
    if (!trip) throw missingTrip(cred);
    const actor = await resolveActor(tx, trip, cred, ctx.now());
    await setNotice(tx, actor.memberId, false);
  });
}
