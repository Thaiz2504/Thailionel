import { resolveActor, type Actor } from '../auth/resolveActor.ts';
import type { Ctx, Credentials } from '../ctx.ts';
import { withTx, type Tx } from '../db.ts';
import { AppError } from '../errors.ts';
import { getKey, putKey } from '../repositories/idempotency.ts';
import { getTrip, type TripRow } from '../repositories/trips.ts';
import { sha256hex } from '../security/tokens.ts';
import { missingTrip } from './common.ts';

export async function readTripLedger<T>(
  ctx: Ctx,
  tripId: string,
  cred: Credentials,
  read: (tx: Tx, trip: TripRow, actor: Actor, now: Date) => Promise<T>,
): Promise<T> {
  return withTx(
    ctx,
    async (tx) => {
      await tx.query('set transaction isolation level repeatable read');
      const trip = await getTrip(tx, tripId);
      if (!trip) throw missingTrip(cred);
      const now = ctx.now();
      const actor = await resolveActor(tx, trip, cred, now);
      return read(tx, trip, actor, now);
    },
    { serializationRetries: 2 },
  );
}

export const canSettle = (status: TripRow['status']): boolean =>
  status === 'FINALIZED' || status === 'CLOSED' || status === 'CANCELLED';

// Người gọi đã khóa kèo, nên đọc khóa, tạo giao dịch và ghi kết quả chạy tuần tự cho mỗi kèo.
export async function createLedgerEntry<T extends Record<string, string>>(
  tx: Tx,
  input: {
    kind: 'expense' | 'settlement';
    actor: Actor;
    key: string;
    payload: object;
    now: Date;
  },
  create: () => Promise<{ id: string; body: T }>,
): Promise<T> {
  const { kind, actor, key, payload, now } = input;
  if (!key) throw new AppError('ERR_VALIDATION', 'Thiếu Idempotency-Key.', { field: 'Idempotency-Key' });
  const scope = `${kind}:${actor.tripId}:${actor.memberId}`;
  const requestHash = sha256hex(JSON.stringify(payload));
  const prev = await getKey(tx, scope, key, now);
  if (prev) {
    if (prev.request_hash !== requestHash)
      throw new AppError('ERR_IDEMPOTENCY', 'Cùng khóa nhưng khác nội dung.');
    return prev.response_body as T;
  }
  const { id, body } = await create();
  await putKey(tx, { scope, key, requestHash, memberId: actor.memberId, resourceId: id, body, now });
  return body;
}
