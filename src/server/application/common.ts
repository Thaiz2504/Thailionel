import type { Ctx, Credentials } from '../ctx.ts';
import type { Tx } from '../db.ts';
import { AppError } from '../errors.ts';
import { lockTrip, type TripRow } from '../repositories/trips.ts';
import { resolveActor, type Actor } from '../auth/resolveActor.ts';

// Kèo không tồn tại phải trông giống hệt kèo có thật mà người gọi không thuộc về, để không dò ra kèo nào tồn tại:
// có danh tính tổ chức thì 404, không có thì 401 (cùng kết quả như với kèo có thật).
export function missingTrip(cred: Credentials): AppError {
  return new AppError(cred.userId ? 'ERR_NOT_FOUND' : 'ERR_UNAUTHENTICATED');
}

// Khuôn chung của mọi thao tác ghi (BR-27): khóa dòng kèo, rồi mới đọc lại phiên/hồ sơ người gọi.
export async function lockAndResolve(
  ctx: Ctx,
  tx: Tx,
  tripId: string,
  cred: Credentials,
): Promise<{ trip: TripRow; actor: Actor }> {
  const trip = await lockTrip(tx, tripId);
  if (!trip) throw missingTrip(cred);
  const actor = await resolveActor(tx, trip, cred, ctx.now());
  return { trip, actor };
}
export function requireOrganizer(actor: Actor): void {
  if (!actor.isOrganizer) throw new AppError('ERR_FORBIDDEN');
}
