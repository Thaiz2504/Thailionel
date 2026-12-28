import { z } from 'zod';
import { avatars } from '../../shared/account.ts';
import { newPasswordSchema } from '../../shared/schemas/auth.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { AppError } from '../errors.ts';
import { AuthServiceError } from '../auth/service.ts';
import { readCookie, ORG_ACCESS_COOKIE, ORG_REFRESH_COOKIE, clearOrgSessionCookies } from './cookies.ts';
import { enforceRate, LIMITS } from './rateLimit.ts';
import type { Route, RouteCtx } from './routes.ts';

function device(agent: string | null) {
  if (!agent) return 'Thiết bị chưa xác định';
  const os = /Android/.test(agent)
    ? 'Android'
    : /iPhone|iPad/.test(agent)
      ? 'iOS'
      : /Windows/.test(agent)
        ? 'Windows'
        : /Macintosh/.test(agent)
          ? 'macOS'
          : /Linux/.test(agent)
            ? 'Linux'
            : '';
  const browser = /Edg/.test(agent)
    ? 'Edge'
    : /Firefox|FxiOS/.test(agent)
      ? 'Firefox'
      : /Chrome|CriOS/.test(agent)
        ? 'Chrome'
        : /Safari/.test(agent)
          ? 'Safari'
          : 'Trình duyệt';
  return [browser, os].filter(Boolean).join(' · ');
}
async function identify(c: RouteCtx) {
  const svc = c.deps.authService;
  const token =
    readCookie(c.cookieHeader, ORG_ACCESS_COOKIE) || readCookie(c.cookieHeader, ORG_REFRESH_COOKIE);
  if (!svc?.accountSession) throw new AppError('ERR_FORBIDDEN', 'Quản lý tài khoản yêu cầu cấu hình Neon.');
  const session = token && (await svc.accountSession(token));
  if (!session || session.userId !== c.cred.userId) throw new AppError('ERR_UNAUTHENTICATED');
  return { user: session.userId, current: session.id, token, svc, db: c.ctx.pool };
}
const profile = z
  .object({ name: z.string().trim().min(1).max(40), image: z.enum(avatars).nullable() })
  .strict();
const password = z.object({ current: z.string().min(1).max(128), password: newPasswordSchema }).strict();
const revoke = z.discriminatedUnion('scope', [
  z.object({ scope: z.literal('one'), id: z.string().uuid() }).strict(),
  z.object({ scope: z.literal('others') }).strict(),
  z.object({ scope: z.literal('all') }).strict(),
]);
export const ACCOUNT_ROUTES: Route[] = [
  {
    method: 'GET',
    path: '/api/account',
    identity: 'user',
    rate: 'none',
    name: 'Account profile and sessions',
    async run(c) {
      const { db, user, current, svc } = await identify(c);
      const record = (
        await db.query('select name,email,image,"emailVerified" from ck_auth_user where id=$1', [user])
      ).rows[0];
      if (!record) throw new AppError('ERR_UNAUTHENTICATED');
      const list = await db.query(
        'select id,"userAgent","createdAt","expiresAt" from ck_auth_session where "userId"=$1 and "expiresAt">now() order by (id=$2) desc,"createdAt" desc',
        [user, current],
      );
      return {
        body: {
          name: record.name,
          email: record.email,
          verified: record.emailVerified,
          mail: !!svc.capabilities?.emailLogin,
          image: avatars.includes(record.image) ? record.image : null,
          sessions: list.rows.map((r) => ({
            id: r.id,
            current: r.id === current,
            device: device(r.userAgent),
            created: r.createdAt,
            expires: r.expiresAt,
          })),
        },
      };
    },
  },
  {
    method: 'PUT',
    path: '/api/account',
    identity: 'user',
    rate: 'write',
    name: 'Update personal profile',
    async run(c) {
      const { db, user } = await identify(c);
      const body = parse(profile, await c.body());
      await db.query('update ck_auth_user set name=$1,image=$2,"updatedAt"=now() where id=$3', [
        body.name,
        body.image,
        user,
      ]);
      return { body: { done: true } };
    },
  },
  {
    method: 'POST',
    path: '/api/account/sessions',
    identity: 'user',
    rate: 'write',
    name: 'Revoke account sessions',
    async run(c) {
      const { db, user, current } = await identify(c);
      const body = parse(revoke, await c.body());
      if (body.scope === 'one') {
        if (body.id === current) throw new AppError('ERR_VALIDATION', 'Dùng nút đăng xuất cho phiên này.');
        await db.query('delete from ck_auth_session where "userId"=$1 and id=$2', [user, body.id]);
      } else if (body.scope === 'others')
        await db.query('delete from ck_auth_session where "userId"=$1 and id<>$2', [user, current]);
      else await db.query('delete from ck_auth_session where "userId"=$1', [user]);
      return {
        body: { done: true },
        extraCookies: body.scope === 'all' ? clearOrgSessionCookies(c.deps.secureCookies) : [],
      };
    },
  },
  {
    method: 'POST',
    path: '/api/account/password',
    identity: 'user',
    rate: 'write',
    name: 'Change password and end sessions',
    async run(c) {
      const { svc, token, db, user } = await identify(c);
      const body = parse(password, await c.body());
      if (body.current === body.password)
        throw new AppError('ERR_VALIDATION', 'Mật khẩu mới phải khác mật khẩu hiện tại.');
      await enforceRate(c.deps.limiter, 'change-password:' + user, LIMITS.emailVerifyAddress);
      if (!svc.changePassword) throw new AppError('ERR_FORBIDDEN');
      try {
        await svc.changePassword(token, body.current, body.password);
      } catch (e) {
        if (e instanceof AuthServiceError && e.kind === 'PASSWORD_REJECTED')
          throw new AppError('ERR_VALIDATION', 'Hãy kiểm tra mật khẩu hiện tại và thử lại.');
        throw e;
      }
      await db.query('delete from ck_auth_session where "userId"=$1', [user]);
      return { body: { done: true }, extraCookies: clearOrgSessionCookies(c.deps.secureCookies) };
    },
  },
  {
    method: 'POST',
    path: '/api/account/verify',
    identity: 'user',
    rate: 'write',
    name: 'Send account verification OTP',
    async run(c) {
      const { svc, db, user } = await identify(c);
      if (!svc.sendVerification || !svc.capabilities?.emailLogin)
        throw new AppError('ERR_EMAIL_SEND', 'Chưa cấu hình gửi thư.');
      const row = (await db.query('select email,"emailVerified" from ck_auth_user where id=$1', [user]))
        .rows[0];
      if (!row || row.emailVerified)
        throw new AppError('ERR_VALIDATION', 'Hãy tải lại hồ sơ để kiểm tra email.');
      await enforceRate(c.deps.limiter, 'verify-account:' + user, LIMITS.passwordResetSend);
      await svc.sendVerification(row.email);
      return { body: { sent: true } };
    },
  },
];
