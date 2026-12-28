import { ACCOUNT_ROUTES } from './accountRoutes.ts';
import { changePlan } from '../application/itinerary.ts';
import type { Ctx, Credentials } from '../ctx.ts';
import { AuthServiceError } from '../auth/service.ts';
import { safeNextPath } from '../auth/safeNext.ts';
import { clearOrgSessionCookies, ORG_ACCESS_COOKIE, readCookie, setOrgSessionCookies } from './cookies.ts';
import { enforceRate, LIMITS } from './rateLimit.ts';
import type { HttpDeps } from './types.ts';
import { emailLinkSchema, emailTokenHashSchema, emailVerifySchema } from '../../shared/schemas/auth.ts';
import { AppError } from '../errors.ts';
import { PASSWORD_ROUTES } from './passwordRoutes.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { inviteEnabledSchema, inviteRotateSchema, redeemSchema } from '../../shared/schemas/invite.ts';
import { createTrip } from '../application/uc02-create-trip.ts';
import { getInvite, rotateInvite, setInviteEnabled } from '../application/uc03-invite.ts';
import { getInviteInfo, joinTrip } from '../application/uc04-join.ts';
import {
  createRecoveryLink,
  dismissRecoveryNotice,
  redeemRecoveryLink,
} from '../application/uc05-recovery.ts';
import { getOverview, listMyTrips } from '../application/uc06-overview.ts';
import { setAvailability } from '../application/uc07-availability.ts';
import { openPoll } from '../application/uc08-open-poll.ts';
import { submitBallot } from '../application/uc09-ballot.ts';
import { finalizeTrip } from '../application/uc10-finalize.ts';
import { setParticipation } from '../application/uc11-participation.ts';
import { changeExpense, createExpense, getExpenses, saveReceipt } from '../application/uc12-expenses.ts';
import { getReceipt, saveBudget, savePayout } from '../application/finance.ts';
import { getBalances } from '../application/uc13-balances.ts';
import { createSettlement, resolveSettlement } from '../application/uc14-settlements.ts';
import { removeMember } from '../application/uc15-remove-member.ts';
import { cancelTrip, closeTrip } from '../application/uc16-close-cancel.ts';
import { anonymizeSelf, deleteAccount } from '../application/uc17-erase.ts';
import {
  cancelPoll,
  extendConfirmDeadline,
  extendVoteDeadline,
  renameTrip,
} from '../application/uc18-adjust.ts';

export type Identity = 'none' | 'user' | 'any'; // user: bắt buộc đăng nhập tổ chức; any: tổ chức hoặc phiên thành viên của kèo
export type Rate = 'link' | 'recovery' | 'write' | 'none';
export type RouteCtx = {
  ctx: Ctx;
  deps: HttpDeps;
  ip: string;
  params: Record<string, string>;
  query: URLSearchParams;
  cred: Credentials;
  requestId: string;
  idempotencyKey: string;
  body: () => Promise<unknown>;
  agent?: string;
  cookieHeader: string | null;
};
export type RouteResult = {
  status?: number;
  body: unknown;
  setSession?: { tripId: string; token: string };
  clearSession?: string;
  /** Chuyển hướng 302 tới đường dẫn nội bộ (đã qua safeNextPath). Khi có, thân phản hồi bị bỏ. */
  redirect?: string;
  /** Cookie bổ sung (phiên người tổ chức) luôn được gửi kèm. */
  extraCookies?: string[];
  /** Mã lỗi để ghi log khi phản hồi không phải lỗi HTTP (ví dụ chuyển về /login?error=...). */
  errorCode?: string;
};
export type Route = {
  maxBodyBytes?: number;
  method: string;
  path: string;
  name: string;
  identity: Identity;
  rate: Rate;
  run: (c: RouteCtx) => Promise<RouteResult>;
};

const ok = (body: unknown): RouteResult => ({ body });
const T = '/api/trips/:tripId';
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const ROUTES: Route[] = [
  {
    method: 'GET',
    path: '/api/auth/capabilities',
    name: 'Available account methods',
    identity: 'none',
    rate: 'none',
    run: async (c) =>
      ok(
        c.deps.authService?.capabilities ?? {
          emailVerification: true,
          emailLogin: !!c.deps.authService,
          passwordRecovery: !!c.deps.authService?.sendPasswordRecovery,
        },
      ),
  },
  ...PASSWORD_ROUTES,
  ...ACCOUNT_ROUTES,
  {
    method: 'POST',
    path: '/api/trips',
    name: 'UC-02 createTrip',
    identity: 'user',
    rate: 'write',
    run: async (c) => ({
      status: 201,
      body: await createTrip(c.ctx, {
        userId: c.cred.userId!,
        idempotencyKey: c.idempotencyKey,
        body: await c.body(),
        requestId: c.requestId,
      }),
    }),
  },
  {
    method: 'GET',
    path: '/api/trips',
    name: 'UC-06 listMyTrips',
    identity: 'user',
    rate: 'none',
    run: async (c) => ok({ trips: await listMyTrips(c.ctx, c.cred.userId!) }),
  },
  {
    method: 'GET',
    path: T,
    name: 'UC-06 getOverview',
    identity: 'any',
    rate: 'none',
    run: async (c) => ok(await getOverview(c.ctx, c.params.tripId!, c.cred)),
  },
  {
    method: 'POST',
    path: T + '/itinerary',
    identity: 'any',
    rate: 'write',
    name: 'Change daily itinerary',
    run: async (c) => ok(await changePlan(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  // UC-18: PATCH chọn thao tác theo trường gửi lên; schema của từng use case là strict nên trường thừa bị từ chối.
  {
    method: 'PATCH',
    path: T,
    name: 'UC-18 adjustTrip',
    identity: 'any',
    rate: 'write',
    run: async (c) => {
      const b = await c.body();
      if (!isObj(b)) throw new AppError('ERR_VALIDATION', 'Thiếu nội dung.');
      if ('name' in b) return ok(await renameTrip(c.ctx, c.params.tripId!, c.cred, b));
      if ('voteDeadline' in b) return ok(await extendVoteDeadline(c.ctx, c.params.tripId!, c.cred, b));
      if ('confirmDeadline' in b) return ok(await extendConfirmDeadline(c.ctx, c.params.tripId!, c.cred, b));
      throw new AppError('ERR_VALIDATION', 'Không có thao tác nào khớp.');
    },
  },
  {
    method: 'DELETE',
    path: T + '/poll',
    name: 'UC-18 cancelPoll',
    identity: 'any',
    rate: 'write',
    run: async (c) => {
      const b = await c.body();
      const q = c.query.get('version');
      return ok(
        await cancelPoll(
          c.ctx,
          c.params.tripId!,
          c.cred,
          b ?? (q === null ? undefined : { version: Number(q) }),
        ),
      );
    },
  },
  {
    method: 'GET',
    path: T + '/invite',
    name: 'UC-03 getInvite',
    identity: 'any',
    rate: 'none',
    run: async (c) => ok(await getInvite(c.ctx, c.params.tripId!, c.cred)),
  },
  {
    method: 'PATCH',
    path: T + '/invite',
    name: 'UC-03 setInviteEnabled',
    identity: 'any',
    rate: 'write',
    run: async (c) =>
      ok(
        await setInviteEnabled(
          c.ctx,
          c.params.tripId!,
          c.cred,
          parse(inviteEnabledSchema, await c.body()).enabled,
        ),
      ),
  },
  {
    method: 'POST',
    path: T + '/invite/rotate',
    name: 'UC-03 rotateInvite',
    identity: 'any',
    rate: 'write',
    run: async (c) =>
      ok(
        await rotateInvite(
          c.ctx,
          c.params.tripId!,
          c.cred,
          parse(inviteRotateSchema, await c.body()).version,
        ),
      ),
  },
  {
    method: 'GET',
    path: '/api/invites/:token',
    name: 'UC-04 getInviteInfo',
    identity: 'none',
    rate: 'link',
    run: async (c) => ok(await getInviteInfo(c.ctx, c.params.token!)),
  },
  // join: tầng handler tra mã kèo từ token để đọc đúng cookie, nên c.cred có thể đã mang phiên của kèo này
  {
    method: 'POST',
    path: '/api/invites/:token/join',
    name: 'UC-04 joinTrip',
    identity: 'any',
    rate: 'link',
    run: async (c) => {
      const r = await joinTrip(c.ctx, {
        token: c.params.token!,
        idempotencyKey: c.idempotencyKey,
        body: await c.body(),
        cred: c.cred,
        requestId: c.requestId,
      });
      // token phiên chỉ đi qua cookie, không bao giờ nằm trong thân phản hồi
      return {
        body: { tripId: r.tripId, memberId: r.memberId },
        ...(r.sessionToken ? { setSession: { tripId: r.tripId, token: r.sessionToken } } : {}),
      };
    },
  },
  {
    method: 'POST',
    path: T + '/members/:memberId/recovery-links',
    name: 'UC-05 createRecoveryLink',
    identity: 'any',
    rate: 'write',
    run: async (c) => {
      const r = await createRecoveryLink(c.ctx, {
        tripId: c.params.tripId!,
        targetMemberId: c.params.memberId!,
        cred: c.cred,
        requestId: c.requestId,
      });
      return ok({ token: r.token, expiresAt: r.expiresAt });
    },
  },
  {
    method: 'POST',
    path: '/api/recovery/redeem',
    name: 'UC-05 redeemRecoveryLink',
    identity: 'none',
    rate: 'recovery',
    run: async (c) => {
      const r = await redeemRecoveryLink(c.ctx, {
        token: parse(redeemSchema, await c.body()).token,
        requestId: c.requestId,
      });
      return {
        body: { tripId: r.tripId, memberId: r.memberId, notice: r.notice },
        setSession: { tripId: r.tripId, token: r.sessionToken },
      };
    },
  },
  {
    method: 'DELETE',
    path: T + '/me/recovery-notice',
    name: 'UC-05 dismissRecoveryNotice',
    identity: 'any',
    rate: 'write',
    run: async (c) => {
      await dismissRecoveryNotice(c.ctx, c.params.tripId!, c.cred);
      return ok({ done: true });
    },
  },
  {
    method: 'PUT',
    path: T + '/me/availability',
    name: 'UC-07 setAvailability',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await setAvailability(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'POST',
    path: T + '/poll',
    name: 'UC-08 openPoll',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await openPoll(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'PUT',
    path: T + '/me/ballot',
    name: 'UC-09 submitBallot',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await submitBallot(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'POST',
    path: T + '/finalize',
    name: 'UC-10 finalizeTrip',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await finalizeTrip(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'PUT',
    path: T + '/me/participation',
    name: 'UC-11 setParticipation',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await setParticipation(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'GET',
    path: T + '/expenses',
    name: 'UC-12 getExpenses',
    identity: 'any',
    rate: 'none',
    run: async (c) => ok(await getExpenses(c.ctx, c.params.tripId!, c.cred)),
  },
  {
    method: 'POST',
    path: T + '/expenses',
    name: 'UC-12 createExpense',
    identity: 'any',
    rate: 'write',
    run: async (c) =>
      ok(await createExpense(c.ctx, c.params.tripId!, c.cred, await c.body(), c.idempotencyKey, c.requestId)),
  },
  {
    method: 'PATCH',
    path: T + '/expenses/:expenseId',
    name: 'UC-12 updateExpense',
    identity: 'any',
    rate: 'write',
    run: async (c) =>
      ok(
        await changeExpense(
          c.ctx,
          c.params.tripId!,
          c.cred,
          c.params.expenseId!,
          await c.body(),
          'update',
          c.requestId,
        ),
      ),
  },
  {
    method: 'DELETE',
    path: T + '/expenses/:expenseId',
    name: 'UC-12 deleteExpense',
    identity: 'any',
    rate: 'write',
    run: async (c) =>
      ok(
        await changeExpense(
          c.ctx,
          c.params.tripId!,
          c.cred,
          c.params.expenseId!,
          await c.body(),
          'delete',
          c.requestId,
        ),
      ),
  },
  {
    method: 'GET',
    path: T + '/expenses/:expenseId/receipt',
    name: 'View expense receipt',
    identity: 'any',
    rate: 'none',
    run: async (c) => ok(await getReceipt(c.ctx, c.params.tripId!, c.cred, c.params.expenseId!)),
  },
  {
    method: 'PUT',
    path: T + '/expenses/:expenseId/receipt',
    name: 'Save or remove receipt',
    identity: 'any',
    rate: 'write',
    maxBodyBytes: 704000,
    run: async (c) =>
      ok(await saveReceipt(c.ctx, c.params.tripId!, c.cred, c.params.expenseId!, await c.body())),
  },
  {
    method: 'PUT',
    path: T + '/budget',
    name: 'Set trip budget',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await saveBudget(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'PUT',
    path: T + '/me/payout',
    name: 'Update own transfer details',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await savePayout(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'GET',
    path: T + '/balances',
    name: 'UC-13 getBalances',
    identity: 'any',
    rate: 'none',
    run: async (c) => ok(await getBalances(c.ctx, c.params.tripId!, c.cred)),
  },
  {
    method: 'POST',
    path: T + '/settlements',
    name: 'UC-14 createSettlement',
    identity: 'any',
    rate: 'write',
    run: async (c) =>
      ok(
        await createSettlement(
          c.ctx,
          c.params.tripId!,
          c.cred,
          await c.body(),
          c.idempotencyKey,
          c.requestId,
        ),
      ),
  },
  ...(['confirm', 'reject', 'cancel'] as const).map((action): Route => ({
    method: 'POST',
    path: T + '/settlements/:settlementId/' + action,
    name: `UC-14 ${action}Settlement`,
    identity: 'any',
    rate: 'write',
    run: async (c) =>
      ok(
        await resolveSettlement(c.ctx, c.params.tripId!, c.cred, c.params.settlementId!, action, c.requestId),
      ),
  })),
  {
    method: 'DELETE',
    path: T + '/members/:memberId',
    name: 'UC-15 removeMember',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await removeMember(c.ctx, c.params.tripId!, c.cred, c.params.memberId!)),
  },
  {
    method: 'POST',
    path: T + '/close',
    name: 'UC-16 closeTrip',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await closeTrip(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'POST',
    path: T + '/cancel',
    name: 'UC-16 cancelTrip',
    identity: 'any',
    rate: 'write',
    run: async (c) => ok(await cancelTrip(c.ctx, c.params.tripId!, c.cred, await c.body())),
  },
  {
    method: 'POST',
    path: T + '/me/anonymize',
    name: 'UC-17 anonymizeSelf',
    identity: 'any',
    rate: 'write',
    run: async (c) => ({
      body: await anonymizeSelf(c.ctx, c.params.tripId!, c.cred, await c.body()),
      clearSession: c.params.tripId!,
    }),
  },
  {
    method: 'DELETE',
    path: '/api/account',
    name: 'UC-17 deleteAccount',
    identity: 'user',
    rate: 'write',
    run: async (c) => ({
      body: await deleteAccount(c.ctx, c.cred.userId!, await c.body()),
      extraCookies: clearOrgSessionCookies(c.deps.secureCookies),
    }),
  },
  // UC-01. Trình duyệt chỉ gọi API của ứng dụng, không gọi thẳng dịch vụ xác thực. Luôn trả { sent: true } để không lộ email nào đã có tài khoản.
  {
    method: 'POST',
    path: '/api/auth/email-link',
    name: 'UC-01 sendEmailLink',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc) throw new AppError('ERR_INTERNAL', 'Chưa cấu hình dịch vụ xác thực.');
      const b = parse(emailLinkSchema, await c.body());
      const email = b.email;
      await enforceRate(c.deps.limiter, `email:${email}|${c.ip}`, LIMITS.emailLink);
      await enforceRate(c.deps.limiter, `emailip:${c.ip}`, LIMITS.emailLinkIp);
      const redirectTo = `${c.deps.appOrigin}/auth/callback?next=${encodeURIComponent(safeNextPath(b.next))}`;
      try {
        await svc.sendEmailLink(email, redirectTo);
      } catch (e) {
        if (e instanceof AuthServiceError && e.kind === 'RATE_LIMIT')
          throw new AppError('ERR_RATE_LIMIT', 'Vừa gửi liên kết, hãy chờ một chút rồi gửi lại.', {
            retryAfterSec: 60,
          }); // A2
        throw new AppError('ERR_EMAIL_SEND', 'Không gửi được email, hãy thử lại.'); // E2
      }
      return ok({ sent: true });
    },
  },
  {
    method: 'POST',
    path: '/api/auth/email-verify',
    name: 'UC-01 verifyEmail',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc) throw new AppError('ERR_INTERNAL', 'Chưa cấu hình dịch vụ xác thực.');
      await enforceRate(c.deps.limiter, `email-verify-ip:${c.ip}`, LIMITS.emailVerifyIp);
      const body = parse(emailVerifySchema, await c.body());
      if ('email' in body) {
        await enforceRate(c.deps.limiter, `email-verify-address:${body.email}`, LIMITS.emailVerifyAddress);
      }
      let session;
      try {
        session =
          'tokenHash' in body
            ? await svc.verifyEmailToken(body.tokenHash)
            : await svc.verifyEmailCode(body.email, body.code);
      } catch (e) {
        if (e instanceof AuthServiceError && e.kind === 'RATE_LIMIT') {
          throw new AppError('ERR_RATE_LIMIT', 'Bạn đã thử nhiều lần. Hãy đợi một phút rồi thử lại.', {
            retryAfterSec: 60,
          });
        }
        throw new AppError('ERR_INTERNAL', 'Dịch vụ xác thực đang gặp sự cố. Hãy thử lại sau.');
      }
      if (!session) {
        throw new AppError(
          'ERR_AUTH_LINK',
          'tokenHash' in body
            ? 'Liên kết đã hết hạn, đã được dùng hoặc không hợp lệ. Hãy yêu cầu liên kết mới.'
            : 'Mã xác nhận sai hoặc đã hết hạn. Kiểm tra mã trong email mới nhất.',
        );
      }
      return {
        body: { redirectTo: safeNextPath(body.next) },
        extraCookies: setOrgSessionCookies(session, c.deps.secureCookies),
      };
    },
  },
  // Đăng xuất. Luôn xóa cookie; hủy phiên ở dịch vụ xác thực chỉ là cố gắng hết sức. Cần Origin đúng như mọi POST (chống bị ép đăng xuất).
  {
    method: 'POST',
    path: '/api/auth/logout',
    name: 'UC-01 logout',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      const at = readCookie(c.cookieHeader, ORG_ACCESS_COOKIE);
      if (at && c.deps.authService) await c.deps.authService.signOut(at).catch(() => {});
      return { body: { ok: true }, extraCookies: clearOrgSessionCookies(c.deps.secureCookies) };
    },
  },
  // Kiểm tra sức khỏe cho nền tảng triển khai: chỉ hỏi CSDL, không lộ gì.
  {
    method: 'GET',
    path: '/api/health',
    name: 'health',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      await c.ctx.pool.query('select 1');
      return ok({ ok: true });
    },
  },
  {
    method: 'GET',
    path: '/auth/callback',
    name: 'UC-01 authCallback',
    identity: 'none',
    rate: 'link',
    run: async (c) => {
      const fail = (code: string): RouteResult => ({
        body: null,
        redirect: `/login?error=${code}`,
        errorCode: code,
      });
      if (!c.deps.authService) return fail('ERR_INTERNAL');
      const tokenHash = emailTokenHashSchema.safeParse(c.query.get('token_hash'));
      const type = c.query.get('type');
      if (!tokenHash.success || !['email', 'signup', 'recovery'].includes(type ?? ''))
        return fail('ERR_AUTH_LINK');
      const query = new URLSearchParams(
        type === 'recovery'
          ? { mode: 'reset', next: safeNextPath(c.query.get('next'), '/trips') }
          : { confirm: 'email', next: safeNextPath(c.query.get('next')) },
      );
      const fragment = new URLSearchParams({ token_hash: tokenHash.data });
      return { body: null, redirect: `/login?${query}#${fragment}` };
    },
  },
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_PARAMS = new Set(['tripId', 'memberId', 'expenseId', 'settlementId']);

export type Matched = { route: Route; params: Record<string, string> };
export function matchRoute(method: string, pathname: string): Matched | undefined {
  const segs = pathname.split('/');
  for (const route of ROUTES) {
    if (route.method !== method) continue;
    const pat = route.path.split('/');
    if (pat.length !== segs.length) continue;
    const params: Record<string, string> = {};
    let good = true;
    for (let i = 0; i < pat.length && good; i++) {
      const p = pat[i]!,
        s = segs[i]!;
      if (p.startsWith(':')) {
        let v: string;
        try {
          v = decodeURIComponent(s);
        } catch {
          good = false;
          break;
        }
        const name = p.slice(1);
        if (v === '' || v.length > 200 || (UUID_PARAMS.has(name) && !UUID.test(v)))
          good = false; // id không phải UUID: 404, không để PostgreSQL ném lỗi 500
        else params[name] = v;
      } else if (p !== s) good = false;
    }
    if (good) return { route, params };
  }
  return undefined;
}
