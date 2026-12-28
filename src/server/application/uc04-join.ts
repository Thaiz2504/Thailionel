import type { Ctx, Credentials } from '../ctx.ts';
import { withTx, isUniqueViolation } from '../db.ts';
import { AppError } from '../errors.ts';
import { sha256hex } from '../security/tokens.ts';
import { normalizeDisplayName } from '../domain/names.ts';
import { canJoin } from '../domain/tripState.ts';
import { findTripIdByInviteHash, lockTrip, getTrip } from '../repositories/trips.ts';
import { countLive, getMember, insertMember, isLive, nameTaken } from '../repositories/members.ts';
import { createSession, revokeSessions } from '../repositories/sessions.ts';
import { getKey, putKey } from '../repositories/idempotency.ts';
import { tryResolveActor } from '../auth/resolveActor.ts';
import { audit } from '../repositories/audit.ts';
import { joinSchema, parse } from '../../shared/schemas/trip.ts';

// UC-04 bước 2: chỉ trả tên kèo, khung ngày, còn nhận người không. Link sai, khóa hay đã thay: cùng một lỗi.
export async function getInviteInfo(ctx: Ctx, token: string) {
  return withTx(ctx, async (tx) => {
    const id = await findTripIdByInviteHash(tx, sha256hex(token));
    const trip = id ? await getTrip(tx, id) : undefined;
    if (!trip || !trip.invite_enabled) throw new AppError('ERR_LINK_INVALID');
    return {
      name: trip.name,
      windowStart: trip.window_start,
      windowEnd: trip.window_end,
      accepting: canJoin(trip.status, trip.confirm_deadline, ctx.now()),
    };
  });
}

export type JoinResult = { tripId: string; memberId: string; sessionToken: string | null };

export async function joinTrip(
  ctx: Ctx,
  input: { token: string; idempotencyKey: string; body: unknown; cred?: Credentials; requestId?: string },
): Promise<JoinResult> {
  const b = parse(joinSchema, input.body);
  const me = normalizeDisplayName(b.displayName);
  if (!input.idempotencyKey)
    throw new AppError('ERR_VALIDATION', 'Thiếu Idempotency-Key.', { field: 'Idempotency-Key' });
  const hash = sha256hex(input.token);
  const now = ctx.now();

  return withTx(ctx, async (tx) => {
    const id = await findTripIdByInviteHash(tx, hash);
    if (!id) throw new AppError('ERR_LINK_INVALID');
    const trip = await lockTrip(tx, id); // BR-27: khóa trước
    if (!trip || trip.invite_token_hash !== hash) throw new AppError('ERR_LINK_INVALID'); // link đã đổi trong lúc chờ khóa

    // A1: đã có phiên hợp lệ hoặc là người tổ chức: vào thẳng, không tạo hồ sơ mới
    const existing = await tryResolveActor(tx, trip, input.cred ?? {}, now);
    if (existing) return { tripId: trip.id, memberId: existing.memberId, sessionToken: null };

    // A2: gửi lại cùng khóa. Chỉ cấp phiên khi token còn đúng, link đang bật, thành viên chưa bị gỡ hay ẩn danh.
    const scope = 'join:' + trip.id;
    const requestHash = sha256hex(JSON.stringify([me.display]));
    const prev = await getKey(tx, scope, input.idempotencyKey, now);
    if (prev) {
      if (prev.request_hash !== requestHash) throw new AppError('ERR_IDEMPOTENCY');
      const m = prev.member_id ? await getMember(tx, trip.id, prev.member_id) : undefined;
      if (!trip.invite_enabled || !m || !isLive(m)) throw new AppError('ERR_LINK_INVALID');
      await revokeSessions(tx, m.id, now);
      return { tripId: trip.id, memberId: m.id, sessionToken: await createSession(tx, m.id, now) };
    }

    // Thứ tự kiểm tra theo UC-04: token (đã xong), trạng thái và hạn, link bật, sức chứa, trùng tên
    if (!canJoin(trip.status, trip.confirm_deadline, now)) throw new AppError('ERR_JOIN_CLOSED');
    if (!trip.invite_enabled) throw new AppError('ERR_LINK_INVALID');
    if ((await countLive(tx, trip.id)) >= 30) throw new AppError('ERR_TRIP_FULL');
    if (await nameTaken(tx, trip.id, me.key)) throw new AppError('ERR_NAME_TAKEN');

    let memberId: string;
    try {
      memberId = await insertMember(tx, {
        tripId: trip.id,
        userId: null,
        isOrganizer: false,
        displayName: me.display,
        nameKey: me.key,
        consentAt: now,
      });
    } catch (e) {
      if (isUniqueViolation(e, 'members_name_live')) throw new AppError('ERR_NAME_TAKEN');
      throw e;
    }
    const sessionToken = await createSession(tx, memberId, now);
    await audit(tx, {
      tripId: trip.id,
      actorMemberId: memberId,
      action: 'MEMBER_JOINED',
      entityType: 'member',
      entityId: memberId,
      requestId: input.requestId,
    });
    // Bản ghi idempotency không chứa token.
    await putKey(tx, {
      scope,
      key: input.idempotencyKey,
      requestHash,
      memberId,
      resourceId: memberId,
      body: { tripId: trip.id, memberId },
      now,
    });
    return { tripId: trip.id, memberId, sessionToken };
  });
}

// Tầng http cần mã kèo để chọn đúng cookie phiên (ck_s_<mã kèo>) trước khi gọi joinTrip. Chỉ đọc.
export async function tripIdForInvite(ctx: Ctx, token: string): Promise<string | undefined> {
  return withTx(ctx, (tx) => findTripIdByInviteHash(tx, sha256hex(token)));
}
