import { randomUUID } from 'node:crypto';
import type { Ctx } from '../ctx.ts';
import { withTx } from '../db.ts';
import { AppError } from '../errors.ts';
import { normalizeDisplayName, validateTripName } from '../domain/names.ts';
import { validateWindow } from '../domain/window.ts';
import { inviteToken, sha256hex } from '../security/tokens.ts';
import { insertTrip } from '../repositories/trips.ts';
import { insertMember } from '../repositories/members.ts';
import { getKey, putKey } from '../repositories/idempotency.ts';
import { audit } from '../repositories/audit.ts';
import { createTripSchema, parse } from '../../shared/schemas/trip.ts';

export type CreateTripInput = { userId: string; idempotencyKey: string; body: unknown; requestId?: string };

// UC-02. Khóa theo tài khoản (BR-26) làm tạo kèo và xóa tài khoản chạy lần lượt.
export async function createTrip(ctx: Ctx, input: CreateTripInput): Promise<{ tripId: string }> {
  const b = parse(createTripSchema, input.body);
  const now = ctx.now();
  const name = validateTripName(b.name);
  const me = normalizeDisplayName(b.displayName);
  validateWindow(b.windowStart, b.windowEnd, now);
  if (!input.idempotencyKey)
    throw new AppError('ERR_VALIDATION', 'Thiếu Idempotency-Key.', { field: 'Idempotency-Key' });

  return withTx(ctx, async (tx) => {
    await tx.query('select pg_advisory_xact_lock(hashtext($1))', ['acct:' + input.userId]);
    if ((await tx.query('select 1 from account_deletions where user_id = $1', [input.userId])).rowCount) {
      throw new AppError('ERR_UNAUTHENTICATED', 'Tài khoản đã yêu cầu xóa.');
    }
    const scope = 'create:' + input.userId;
    const requestHash = sha256hex(JSON.stringify([name, me.display, b.windowStart, b.windowEnd]));
    const prev = await getKey(tx, scope, input.idempotencyKey, now);
    if (prev) {
      if (prev.request_hash !== requestHash)
        throw new AppError('ERR_IDEMPOTENCY', 'Cùng khóa nhưng khác nội dung.');
      return prev.response_body as { tripId: string };
    }
    const tripId = randomUUID();
    const token = inviteToken(ctx.inviteSecret, tripId, 1);
    await insertTrip(tx, {
      id: tripId,
      organizerUserId: input.userId,
      name,
      start: b.windowStart,
      end: b.windowEnd,
      tokenHash: sha256hex(token),
    });
    const memberId = await insertMember(tx, {
      tripId,
      userId: input.userId,
      isOrganizer: true,
      displayName: me.display,
      nameKey: me.key,
      consentAt: now,
    });
    await audit(tx, {
      tripId,
      actorMemberId: memberId,
      action: 'TRIP_CREATED',
      entityType: 'trip',
      entityId: tripId,
      requestId: input.requestId,
    });
    const body = { tripId };
    await putKey(tx, {
      scope,
      key: input.idempotencyKey,
      requestHash,
      memberId: null,
      resourceId: tripId,
      body,
      now,
    });
    return body;
  });
}
