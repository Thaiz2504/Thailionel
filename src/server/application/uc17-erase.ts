import type { Ctx, Credentials } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { audit } from '../repositories/audit.ts';
import { loadLedger } from '../repositories/ledger.ts';
import { getOrganizerMember, isLive } from '../repositories/members.ts';
import type { TripRow } from '../repositories/trips.ts';
import { unsettledSchema } from '../../shared/schemas/lifecycle.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { anonymizeMember } from './anonymize.ts';
import { lockAndResolve } from './common.ts';

// UC-17, nhánh thành viên. Người tổ chức chỉ ẩn danh qua xóa tài khoản (BR-26): ERR_FORBIDDEN.
export async function anonymizeSelf(ctx: Ctx, tripId: string, cred: Credentials, input?: unknown) {
  const body = parse(unsettledSchema, input ?? {});
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (actor.isOrganizer)
      throw new AppError('ERR_FORBIDDEN', 'Người tổ chức xóa dữ liệu qua xóa tài khoản.'); // E3
    const unsettled = (await loadLedger(tx, tripId)).memberOpen(actor.memberId);
    if (unsettled && !body.confirm?.includes('UNSETTLED'))
      throw new AppError('ERR_CONFIRM_REQUIRED', 'Còn số dư hoặc khoản đang chờ.', {
        reasons: ['UNSETTLED'],
      });
    await anonymizeMember(tx, trip, actor.memberId, ctx.now());
    await audit(tx, {
      tripId,
      actorMemberId: actor.memberId,
      action: 'MEMBER_ANONYMIZED',
      entityType: 'member',
      entityId: actor.memberId,
      meta: { unsettled },
    });
    return { done: true }; // tầng http xóa cookie của kèo này
  });
}

// UC-17 A1: người tổ chức xóa tài khoản. Khóa theo mã tài khoản để không chạy song song với tạo kèo (BR-26).
// Phần cơ sở dữ liệu nằm trong một giao dịch; việc xóa ở dịch vụ xác thực chạy sau và phải gọi lại được an toàn.
export async function deleteAccount(ctx: Ctx, userId: string, input?: unknown) {
  const body = parse(unsettledSchema, input ?? {});
  await withTx(ctx, async (tx) => {
    await tx.query('select pg_advisory_xact_lock(hashtext($1))', ['acct:' + userId]);
    const trips = (
      await tx.query<TripRow>('select * from trips where organizer_user_id = $1 order by id for update', [
        userId,
      ])
    ).rows; // thứ tự cố định để không bế tắc
    if (trips.some((t) => t.status !== 'CLOSED' && t.status !== 'CANCELLED'))
      throw new AppError('ERR_ACTIVE_TRIPS', 'Còn kèo đang mở.'); // E1
    const open: string[] = [];
    for (const t of trips) if ((await loadLedger(tx, t.id)).open) open.push(t.id);
    if (open.length > 0 && !body.confirm?.includes('UNSETTLED'))
      throw new AppError('ERR_CONFIRM_REQUIRED', 'Còn số dư hoặc khoản đang chờ.', {
        reasons: ['UNSETTLED'],
        tripIds: open,
      });
    const now = ctx.now();
    for (const t of trips) {
      const org = await getOrganizerMember(tx, t.id);
      if (org && isLive(org)) {
        await anonymizeMember(tx, t, org.id, now);
        await audit(tx, {
          tripId: t.id,
          actorMemberId: org.id,
          action: 'ACCOUNT_DELETED',
          entityType: 'member',
          entityId: org.id,
          meta: { unsettled: open.includes(t.id) },
        });
      }
      await tx.query('update trips set organizer_user_id = null, updated_at = now() where id = $1', [t.id]);
    }
    await tx.query('insert into account_deletions (user_id) values ($1) on conflict do nothing', [userId]); // giữ dòng này kể cả khi bước sau lỗi
  });
  if (ctx.authAdmin) {
    try {
      await ctx.authAdmin.deleteUser(userId);
    } catch {
      throw new AppError(
        'ERR_INTERNAL',
        'Dữ liệu đã được ẩn danh nhưng chưa xóa xong tài khoản đăng nhập. Hãy gọi lại.',
      );
    }
  }
  return { done: true };
}
