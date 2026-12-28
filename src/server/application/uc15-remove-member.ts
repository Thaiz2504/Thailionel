import type { Ctx, Credentials } from '../ctx.ts';
import { eraseFinance } from './finance.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { audit } from '../repositories/audit.ts';
import { deleteJoinKeysOfMember } from '../repositories/idempotency.ts';
import { loadLedger } from '../repositories/ledger.ts';
import { getMember, isLive } from '../repositories/members.ts';
import { revokeSessions } from '../repositories/sessions.ts';
import { lockAndResolve, requireOrganizer } from './common.ts';

// UC-15: người tổ chức gỡ một thành viên, ở mọi trạng thái kèo (BR-23). Lịch sử tiền được giữ.
export async function removeMember(ctx: Ctx, tripId: string, cred: Credentials, targetMemberId: string) {
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    requireOrganizer(actor);
    if (targetMemberId === actor.memberId)
      throw new AppError('ERR_FORBIDDEN', 'Người tổ chức không tự gỡ mình.'); // E1
    const target = await getMember(tx, trip.id, targetMemberId);
    if (!target || !isLive(target)) throw new AppError('ERR_NOT_FOUND');
    if (target.is_organizer) throw new AppError('ERR_FORBIDDEN');
    if ((await loadLedger(tx, trip.id)).memberOpen(target.id))
      throw new AppError('ERR_HAS_BALANCE', 'Thành viên còn số dư hoặc khoản đang chờ.'); // E2
    const now = ctx.now();
    await tx.query('update members set removed_at = $2 where id = $1', [target.id, now]);
    await eraseFinance(tx, target.id);
    await revokeSessions(tx, target.id, now);
    await tx.query(
      'update recovery_links set revoked_at = $2 where member_id = $1 and used_at is null and revoked_at is null',
      [target.id, now],
    );
    await deleteJoinKeysOfMember(tx, trip.id, target.id);
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'MEMBER_REMOVED',
      entityType: 'member',
      entityId: target.id,
    });
    return { removedMemberId: target.id };
  });
}
