import { z } from 'zod';
import type { Ctx, Credentials } from '../ctx.ts';
import { withTx, assertFound, type Tx } from '../db.ts';
import { AppError } from '../errors.ts';
import { lockAndResolve, requireOrganizer } from './common.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { audit } from '../repositories/audit.ts';
import { readTripLedger, canSettle } from './ledger-access.ts';

const limit = z.number().int().min(1).max(999999999999).nullable();
const budget = z.strictObject({ amount: limit, previous: limit });
export async function saveBudget(ctx: Ctx, tripId: string, cred: Credentials, raw: unknown) {
  const { amount, previous } = parse(budget, raw);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    requireOrganizer(actor);
    if (trip.status === 'CLOSED' || trip.status === 'CANCELLED')
      throw new AppError('ERR_STATE', 'Kèo đã kết thúc.');
    const result = await tx.query(
      'update trips set spending_limit_vnd=$2 where id=$1 and spending_limit_vnd is not distinct from $3',
      [tripId, amount, previous],
    );
    if (!result.rowCount) throw new AppError('ERR_VERSION', 'Hạn mức đã thay đổi. Hãy kiểm tra số liệu mới.');
    await audit(tx, { tripId, actorMemberId: actor.memberId, action: 'BUDGET_UPDATED', entityType: 'trip' });
    return { done: true };
  });
}
const payout = z.strictObject({
  bank: z.string().trim().min(2).max(80),
  account: z.string().regex(/^\d{4,30}$/),
  holder: z.string().trim().min(2).max(100),
});
export type Payout = z.infer<typeof payout>;
export async function savePayout(ctx: Ctx, tripId: string, cred: Credentials, raw: unknown) {
  const { details } = parse(z.strictObject({ details: payout.nullable() }), raw);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (!details)
      await tx.query('delete from member_payouts where trip_id=$1 and member_id=$2', [
        tripId,
        actor.memberId,
      ]);
    else {
      if (!canSettle(trip.status)) throw new AppError('ERR_STATE');
      await tx.query(
        `insert into member_payouts(trip_id,member_id,bank,account_number,holder) values($1,$2,$3,$4,$5)
 on conflict(member_id) do update set bank=excluded.bank,account_number=excluded.account_number,holder=excluded.holder`,
        [tripId, actor.memberId, details.bank, details.account, details.holder],
      );
    }
    return { done: true };
  });
}
export async function payoutMap(tx: Tx, tripId: string, ids: string[]) {
  const rows = await tx.query<Payout & { member_id: string }>(
    'select member_id,bank,account_number as account,holder from member_payouts where trip_id=$1 and member_id=any($2::uuid[])',
    [tripId, ids],
  );
  return new Map(rows.rows.map(({ member_id, ...entry }) => [member_id, entry]));
}
export async function eraseFinance(tx: Tx, memberId: string) {
  await tx.query('delete from member_payouts where member_id=$1', [memberId]);
  await tx.query('delete from expense_receipts where uploaded_by=$1', [memberId]);
}
export async function getReceipt(ctx: Ctx, tripId: string, cred: Credentials, expenseId: string) {
  return readTripLedger(ctx, tripId, cred, async (tx) => {
    const record = assertFound(
      (
        await tx.query<{ jpeg: Buffer }>(
          `select r.jpeg from expense_receipts r join expenses e on e.id=r.expense_id and e.trip_id=r.trip_id
 where r.trip_id=$1 and r.expense_id=$2 and e.deleted_at is null`,
          [tripId, expenseId],
        )
      ).rows[0],
    );
    return { image: Buffer.from(record.jpeg).toString('base64') };
  });
}
export async function normalizeReceipt(base64: string) {
  try {
    const bytes = Buffer.from(base64, 'base64');
    if (bytes[0] !== 255 || bytes[1] !== 216) throw new Error();
    const { default: sharp } = await import('sharp');
    const jpeg = await sharp(bytes, { limitInputPixels: 4000000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    if (jpeg.length > 524288) throw new Error();
    return jpeg;
  } catch {
    throw new AppError(
      'ERR_VALIDATION',
      'Ảnh không hợp lệ hoặc quá lớn. Hãy chọn ảnh hóa đơn rõ nét hơn, dung lượng nhỏ hơn.',
    );
  }
}
