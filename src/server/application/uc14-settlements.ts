import { createSettlementSchema } from '../../shared/schemas/ledger.ts';
import { parse } from '../../shared/schemas/trip.ts';
import type { Ctx, Credentials } from '../ctx.ts';
import { assertFound, withTx } from '../db.ts';
import { settlementCap } from '../domain/money.ts';
import { AppError } from '../errors.ts';
import { audit } from '../repositories/audit.ts';
import { listSettlements, loadLedger } from '../repositories/ledger.ts';
import { getMember, isLive } from '../repositories/members.ts';
import { lockAndResolve } from './common.ts';
import { canSettle, createLedgerEntry } from './ledger-access.ts';

export async function createSettlement(
  ctx: Ctx,
  tripId: string,
  cred: Credentials,
  input: unknown,
  key: string,
  requestId?: string,
) {
  const body = parse(createSettlementSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    const now = ctx.now();
    return createLedgerEntry(tx, { kind: 'settlement', actor, key, payload: body, now }, async () => {
      if (!canSettle(trip.status)) throw new AppError('ERR_STATE', 'Kèo chưa đến bước ghi nhận trả tiền.');
      const fromId = actor.memberId;
      const { toId, amountVnd } = body;
      const target = await getMember(tx, trip.id, toId);
      if (!target || toId === fromId || !isLive(target)) {
        throw new AppError('ERR_VALIDATION', 'Người nhận phải là một thành viên còn hiệu lực khác bạn.', {
          field: 'toId',
        });
      }
      const { net, settlements } = await loadLedger(tx, trip.id);
      const maxVnd = settlementCap(net, settlements, fromId, toId);
      if (amountVnd > maxVnd) {
        throw new AppError(
          'ERR_OVER_BALANCE',
          'Số tiền vượt mức có thể ghi nhận sau khi tính các khoản đang chờ.',
          { maxVnd },
        );
      }
      const id = (
        await tx.query<{ id: string }>(
          `insert into settlements (trip_id, from_member_id, to_member_id, amount_vnd, created_at)
         values ($1,$2,$3,$4,$5) returning id`,
          [trip.id, fromId, toId, amountVnd, now],
        )
      ).rows[0]!.id;
      await audit(tx, {
        tripId: trip.id,
        actorMemberId: fromId,
        action: 'SETTLEMENT_CREATED',
        entityType: 'settlement',
        entityId: id,
        requestId,
      });
      return { id, body: { settlementId: id, status: 'PENDING' as const } };
    });
  });
}

const resolution = { confirm: 'CONFIRMED', reject: 'REJECTED', cancel: 'CANCELLED' } as const;

export async function resolveSettlement(
  ctx: Ctx,
  tripId: string,
  cred: Credentials,
  settlementId: string,
  action: keyof typeof resolution,
  requestId?: string,
) {
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (!canSettle(trip.status)) throw new AppError('ERR_STATE', 'Kèo chưa đến bước ghi nhận trả tiền.');
    const item = assertFound((await listSettlements(tx, trip.id, settlementId))[0]);
    const permitted = action === 'cancel' ? item.fromId : item.toId;
    if (actor.memberId !== permitted)
      throw new AppError('ERR_FORBIDDEN', 'Bạn không có quyền xử lý khoản chuyển này.');
    if (item.status !== 'PENDING') throw new AppError('ERR_STATE', 'Khoản chuyển đã được xử lý.');
    const status = resolution[action];
    // Một khoản đã chuyển thật vẫn được xác nhận khi chi phí hoặc số dư thay đổi.
    await tx.query('update settlements set status = $2, resolved_at = $3 where id = $1', [
      item.id,
      status,
      ctx.now(),
    ]);
    await audit(tx, {
      tripId: trip.id,
      actorMemberId: actor.memberId,
      action: `SETTLEMENT_${status}`,
      entityType: 'settlement',
      entityId: item.id,
      requestId,
    });
    return { settlementId: item.id, status };
  });
}
