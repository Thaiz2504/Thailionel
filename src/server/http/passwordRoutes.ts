import { AuthServiceError } from '../auth/service.ts';
import { safeNextPath } from '../auth/safeNext.ts';
import { AppError } from '../errors.ts';
import {
  codePasswordResetSchema,
  emailLinkSchema,
  passwordLoginSchema,
  passwordRegisterSchema,
  passwordUpdateSchema,
  recoveryVerifySchema,
  tokenPasswordResetSchema,
} from '../../shared/schemas/auth.ts';
import { parse } from '../../shared/schemas/trip.ts';
import { ORG_ACCESS_COOKIE, readCookie, setOrgSessionCookies, clearOrgSessionCookies } from './cookies.ts';
import { enforceRate, LIMITS } from './rateLimit.ts';
import type { Route, RouteCtx } from './routes.ts';

function authError(error: unknown): never {
  if (error instanceof AuthServiceError) {
    if (error.kind === 'ACCOUNT_EXISTS')
      throw new AppError(
        'ERR_VALIDATION',
        'Email này đã được đăng ký. Nhập mật khẩu hiện tại để đăng nhập hoặc dùng email khác.',
        { reason: 'ACCOUNT_EXISTS' },
      );
    if (error.kind === 'RATE_LIMIT')
      throw new AppError('ERR_RATE_LIMIT', 'Bạn đã thử nhiều lần. Hãy chờ rồi thử lại.', {
        retryAfterSec: 60,
      });
    if (error.kind === 'PASSWORD_REJECTED')
      throw new AppError(
        'ERR_VALIDATION',
        'Mật khẩu chưa được chấp nhận. Hãy chọn mật khẩu khác hoặc yêu cầu liên kết đặt lại mới.',
      );
    if (error.kind === 'INVALID_CREDENTIALS')
      throw new AppError(
        'ERR_UNAUTHENTICATED',
        'Phiên xác thực đã hết hạn. Hãy mở lại liên kết đặt mật khẩu.',
      );
  }
  throw new AppError('ERR_INTERNAL', 'Dịch vụ xác thực đang gặp sự cố. Hãy thử lại sau.');
}
async function emailRate(c: RouteCtx, email: string) {
  await enforceRate(c.deps.limiter, `password-email:${email}|${c.ip}`, LIMITS.emailLink);
  await enforceRate(c.deps.limiter, `password-email-ip:${c.ip}`, LIMITS.emailLinkIp);
}
const callback = (c: RouteCtx, next?: string) =>
  c.deps.appOrigin + '/auth/callback?next=' + encodeURIComponent(safeNextPath(next, '/trips'));

export const PASSWORD_ROUTES: Route[] = [
  {
    method: 'POST',
    path: '/api/auth/password-reset-code',
    name: 'Reset password with email OTP',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc?.resetPasswordWithCode || svc.capabilities?.passwordRecovery === false)
        throw new AppError('ERR_EMAIL_SEND', 'Chưa thể khôi phục mật khẩu lúc này. Vui lòng thử lại sau.');
      const body = parse(codePasswordResetSchema, await c.body());
      await enforceRate(c.deps.limiter, `password-reset-code-ip:${c.ip}`, LIMITS.emailVerifyIp);
      await enforceRate(c.deps.limiter, `password-reset-code-email:${body.email}`, LIMITS.emailVerifyAddress);
      try {
        await svc.resetPasswordWithCode(body.email, body.code, body.password);
      } catch (error) {
        if (error instanceof AuthServiceError && error.kind === 'INVALID_CREDENTIALS')
          throw new AppError(
            'ERR_RECOVERY_INVALID',
            'Mã không đúng, đã hết hạn hoặc đã dùng. Hãy kiểm tra email mới nhất hoặc yêu cầu mã mới.',
          );
        authError(error);
      }
      return { body: { done: true }, extraCookies: clearOrgSessionCookies(c.deps.secureCookies) };
    },
  },
  {
    method: 'POST',
    path: '/api/auth/password-reset-token',
    name: 'Reset password with one-time provider token',
    identity: 'none',
    rate: 'recovery',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc?.resetPasswordWithToken)
        throw new AppError('ERR_AUTH_LINK', 'Liên kết không phù hợp với nhà cung cấp xác thực.');
      const body = parse(tokenPasswordResetSchema, await c.body());
      try {
        await svc.resetPasswordWithToken(body.token, body.password);
      } catch (error) {
        authError(error);
      }
      return {
        body: { redirectTo: '/login?next=' + encodeURIComponent(safeNextPath(body.next, '/trips')) },
        extraCookies: clearOrgSessionCookies(c.deps.secureCookies),
      };
    },
  },
  {
    method: 'POST',
    path: '/api/auth/login',
    name: 'Password login',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc?.signInPassword) throw new AppError('ERR_INTERNAL', 'Chưa cấu hình đăng nhập mật khẩu.');
      await enforceRate(c.deps.limiter, `password-login-ip:${c.ip}`, LIMITS.emailVerifyIp);
      const body = parse(passwordLoginSchema, await c.body());
      await enforceRate(c.deps.limiter, `password-login-email:${body.email}`, LIMITS.emailVerifyAddress);
      let session;
      try {
        session = await svc.signInPassword(body.email, body.password, c.agent);
      } catch (error) {
        authError(error);
      }
      if (!session)
        throw new AppError(
          'ERR_UNAUTHENTICATED',
          'Email hoặc mật khẩu không đúng, hoặc email chưa được xác nhận.',
        );
      return {
        body: { redirectTo: safeNextPath(body.next, '/trips') },
        extraCookies: setOrgSessionCookies(session, c.deps.secureCookies),
      };
    },
  },
  {
    method: 'POST',
    path: '/api/auth/register',
    name: 'Password registration',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc?.signUpPassword) throw new AppError('ERR_INTERNAL', 'Chưa cấu hình đăng ký mật khẩu.');
      const body = parse(passwordRegisterSchema, await c.body());
      await emailRate(c, body.email);
      let session;
      try {
        session = await svc.signUpPassword(body.email, body.password, callback(c, body.next), c.agent);
      } catch (error) {
        authError(error);
      }
      return session
        ? {
            body: { redirectTo: safeNextPath(body.next, '/trips') },
            extraCookies: setOrgSessionCookies(session, c.deps.secureCookies),
          }
        : { body: { sent: true } };
    },
  },
  {
    method: 'POST',
    path: '/api/auth/password-recovery',
    name: 'Request password recovery',
    identity: 'none',
    rate: 'none',
    run: async (c) => {
      const svc = c.deps.authService;
      if (
        !svc ||
        (!svc.sendPasswordRecoveryCode && !svc.sendPasswordRecovery) ||
        svc.capabilities?.passwordRecovery === false
      )
        throw new AppError('ERR_EMAIL_SEND', 'Chưa thể gửi mã khôi phục lúc này. Vui lòng thử lại sau.');
      const body = parse(emailLinkSchema, await c.body());
      await emailRate(c, body.email);
      if (svc.sendPasswordRecoveryCode) {
        await enforceRate(c.deps.limiter, `password-reset-send:${body.email}`, LIMITS.passwordResetSend);
        try {
          await svc.sendPasswordRecoveryCode(body.email);
        } catch {
          throw new AppError('ERR_EMAIL_SEND', 'Chưa gửi được mã. Bạn hãy thử lại sau một phút.');
        }
        return { body: { sent: true, method: 'code' } };
      }
      try {
        await svc.sendPasswordRecovery!(body.email, callback(c, body.next));
      } catch (error) {
        authError(error);
      }
      return { body: { sent: true } };
    },
  },
  {
    method: 'POST',
    path: '/api/auth/recovery-verify',
    name: 'Verify password recovery',
    identity: 'none',
    rate: 'recovery',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc?.verifyRecoveryToken) throw new AppError('ERR_INTERNAL', 'Chưa cấu hình khôi phục mật khẩu.');
      const body = parse(recoveryVerifySchema, await c.body());
      let session;
      try {
        session = await svc.verifyRecoveryToken(body.tokenHash);
      } catch (error) {
        authError(error);
      }
      if (!session)
        throw new AppError(
          'ERR_AUTH_LINK',
          'Liên kết đặt mật khẩu sai, đã dùng hoặc hết hạn. Hãy yêu cầu email mới.',
        );
      return { body: { verified: true }, extraCookies: setOrgSessionCookies(session, c.deps.secureCookies) };
    },
  },
  // Chỉ dùng access cookie hợp lệ, kiểm tra trực tiếp với nhà cung cấp; không nhận token từ JSON.
  {
    method: 'POST',
    path: '/api/auth/password-update',
    name: 'Update password with valid session cookie',
    identity: 'none',
    rate: 'recovery',
    run: async (c) => {
      const svc = c.deps.authService;
      if (!svc?.updatePassword) throw new AppError('ERR_INTERNAL', 'Chưa cấu hình đổi mật khẩu.');
      const body = parse(passwordUpdateSchema, await c.body());
      const token = readCookie(c.cookieHeader, ORG_ACCESS_COOKIE);
      if (!token)
        throw new AppError(
          'ERR_UNAUTHENTICATED',
          'Hãy xác nhận liên kết trong email trước khi đặt mật khẩu.',
        );
      try {
        if (!(await svc.getUser(token)))
          throw new AuthServiceError('INVALID_CREDENTIALS', 'Phiên không hợp lệ.');
        await svc.updatePassword(token, body.password);
      } catch (error) {
        authError(error);
      }
      return { body: { redirectTo: safeNextPath(body.next, '/trips') } };
    },
  },
];
