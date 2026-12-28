import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { inviteToken, sha256hex } from '../security/tokens.ts';
import { lockTrip, setInvite, type TripRow } from '../repositories/trips.ts';
import { resolveActor } from '../auth/resolveActor.ts';
import { missingTrip } from './common.ts';
import { audit } from '../repositories/audit.ts';

async function organizerTrip(
  ctx: Ctx,
  tx: import('../db.ts').Tx,
  tripId: string,
  cred: Credentials,
): Promise<{ trip: TripRow; memberId: string }> {
  const trip = await lockTrip(tx, tripId);
  if (!trip) throw missingTrip(cred);
  const actor = await resolveActor(tx, trip, cred, ctx.now());
  if (!actor.isOrganizer) throw new AppError('ERR_FORBIDDEN');
  // UC-03: chỉ khi COLLECTING, VOTING hoặc FINALIZED
  if (!['COLLECTING', 'VOTING', 'FINALIZED'].includes(trip.status)) throw new AppError('ERR_STATE');
  return { trip, memberId: actor.memberId };
}

const view = (ctx: Ctx, t: TripRow) => ({
  token: inviteToken(ctx.inviteSecret, t.id, t.invite_version),
  enabled: t.invite_enabled,
  inviteVersion: t.invite_version,
});

// Token dựng lại từ bí mật của server, mã kèo và phiên bản link.
export async function getInvite(ctx: Ctx, tripId: string, cred: Credentials) {
  return withTx(ctx, async (tx) => view(ctx, (await organizerTrip(ctx, tx, tripId, cred)).trip));
}
export async function setInviteEnabled(ctx: Ctx, tripId: string, cred: Credentials, enabled: boolean) {
  return withTx(ctx, async (tx) => {
    const { trip, memberId } = await organizerTrip(ctx, tx, tripId, cred);
    await setInvite(tx, trip.id, { enabled });
    await audit(tx, {
      tripId,
      actorMemberId: memberId,
      action: enabled ? 'INVITE_ENABLED' : 'INVITE_DISABLED',
      entityType: 'trip',
      entityId: tripId,
    });
    return view(ctx, { ...trip, invite_enabled: enabled });
  });
}
// A2: gửi phiên bản đang thấy; lệch thì ERR_VERSION. Link cũ hỏng, thành viên cũ không bị ảnh hưởng (BR-05).
export async function rotateInvite(ctx: Ctx, tripId: string, cred: Credentials, seenVersion: number) {
  return withTx(ctx, async (tx) => {
    const { trip, memberId } = await organizerTrip(ctx, tx, tripId, cred);
    if (trip.invite_version !== seenVersion) throw new AppError('ERR_VERSION');
    const version = trip.invite_version + 1;
    await setInvite(tx, trip.id, {
      rotate: { version, hash: sha256hex(inviteToken(ctx.inviteSecret, trip.id, version)) },
    });
    await audit(tx, {
      tripId,
      actorMemberId: memberId,
      action: 'INVITE_ROTATED',
      entityType: 'trip',
      entityId: tripId,
    });
    return view(ctx, { ...trip, invite_version: version });
  });
}
