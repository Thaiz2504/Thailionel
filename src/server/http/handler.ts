import { randomUUID } from 'node:crypto';
import { AppError, toErrorResponse } from '../errors.ts';
import { sha256hex } from '../security/tokens.ts';
import { tripIdForInvite } from '../application/uc04-join.ts';
import type { Credentials } from '../ctx.ts';
import { clearSessionCookie, readCookie, sessionCookieName, setSessionCookie } from './cookies.ts';
import { enforceRate, LIMITS } from './rateLimit.ts';
import { matchRoute } from './routes.ts';
import type { HttpDeps } from './types.ts';

const MAX_BODY_BYTES = 64 * 1024;
const SAFE_METHODS = new Set(['GET', 'HEAD']);
const KEY_OK = /^[\x21-\x7e]{1,200}$/; // Idempotency-Key: ASCII in được, 1–200 ký tự

// Khung của mọi yêu cầu: khớp route → Origin → tần suất theo IP → danh tính → tần suất theo người → đọc body → use case → đổi lỗi thành phản hồi.
export function createHandler(deps: HttpDeps): (req: Request) => Promise<Response> {
  const getIp = deps.getIp ?? (() => 'unknown');

  return async function handle(req: Request): Promise<Response> {
    const started = Date.now();
    const requestId = 'req_' + randomUUID().replaceAll('-', '').slice(0, 12);
    const url = new URL(req.url);
    const matched = matchRoute(req.method, url.pathname);
    // log ghi mẫu route chứ không ghi đường dẫn thật, vì đường dẫn có thể chứa token mời
    let route = matched ? `${matched.route.method} ${matched.route.path}` : 'UNMATCHED';
    let useCase = matched?.route.name ?? '-';
    let status = 500;
    let errorCode: string | undefined;
    let cause: { name: string; code?: string } | undefined;
    const cookies: string[] = []; // cookie phiên thành viên: bỏ khi lỗi
    const authCookies: string[] = []; // cookie phiên người tổ chức vừa làm mới hoặc xóa: luôn gửi, kể cả khi lỗi (refresh token xoay vòng)

    const respond = (st: number, body: unknown, extra: Record<string, string> = {}): Response => {
      status = st;
      const h = new Headers({
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-request-id': requestId,
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        ...extra,
      });
      for (const c of [...authCookies, ...cookies]) h.append('set-cookie', c);
      return new Response(JSON.stringify(body), { status: st, headers: h });
    };
    const redirect = (path: string): Response => {
      status = 302;
      const h = new Headers({
        location: deps.appOrigin + path,
        'cache-control': 'no-store',
        'x-request-id': requestId,
        'referrer-policy': 'no-referrer',
      });
      for (const c of [...authCookies, ...cookies]) h.append('set-cookie', c);
      return new Response(null, { status: 302, headers: h });
    };

    let tripId: string | undefined = matched?.params.tripId;
    try {
      if (!matched) throw new AppError('ERR_NOT_FOUND');
      const { route: r, params } = matched;
      // 1. Origin: mọi yêu cầu đổi dữ liệu phải đến từ đúng origin của ứng dụng (chống CSRF, bổ sung cho SameSite=Lax)
      if (!SAFE_METHODS.has(req.method) && req.headers.get('origin') !== deps.appOrigin)
        throw new AppError('ERR_FORBIDDEN', 'Nguồn yêu cầu không hợp lệ.');
      // 2. Kích thước body, trước khi đọc
      const declared = Number(req.headers.get('content-length') ?? 0);
      if (declared > (r.maxBodyBytes ?? MAX_BODY_BYTES))
        throw new AppError('ERR_VALIDATION', 'Nội dung quá lớn.');
      // 3. Tần suất theo IP cho link mời và link khôi phục
      const ip = getIp(req);
      const ipRule = r.rate === 'link' ? LIMITS.link : r.rate === 'recovery' ? LIMITS.recovery : undefined;
      if (ipRule) await enforceRate(deps.limiter, `${r.rate}:${ip}`, ipRule);
      // 4. Danh tính: userId của người tổ chức và/hoặc cookie phiên của đúng kèo này
      if (!tripId && r.path === '/api/invites/:token/join')
        tripId = await tripIdForInvite(deps.ctx, params.token!); // chỉ để chọn cookie
      const cred: Credentials = {};
      if (r.identity !== 'none') {
        const ident = await deps.auth.identify(req);
        if (ident?.setCookies) authCookies.push(...ident.setCookies);
        if (ident?.userId) cred.userId = ident.userId;
        if (tripId) {
          const t = readCookie(req.headers.get('cookie'), sessionCookieName(tripId));
          if (t) cred.sessionToken = t;
        }
        if (r.identity === 'user' && !cred.userId) throw new AppError('ERR_UNAUTHENTICATED');
      }
      // 5. Tần suất theo người cho thao tác ghi (không có danh tính thì tính theo IP)
      if (r.rate === 'write') {
        const who = cred.userId
          ? 'u:' + cred.userId
          : cred.sessionToken
            ? 's:' + sha256hex(cred.sessionToken)
            : 'ip:' + ip;
        await enforceRate(deps.limiter, 'write:' + who, LIMITS.write);
      }
      // 6. Idempotency-Key (BR-24) và đọc body
      const rawKey = req.headers.get('idempotency-key') ?? '';
      if (rawKey !== '' && !KEY_OK.test(rawKey))
        throw new AppError('ERR_VALIDATION', 'Idempotency-Key không hợp lệ.', { field: 'Idempotency-Key' });
      let bodyCache: { v: unknown } | undefined;
      const body = async (): Promise<unknown> => (bodyCache ??= { v: await readJson(req, r.maxBodyBytes) }).v;
      // 7. Use case
      const out = await r.run({
        ctx: deps.ctx,
        deps,
        ip,
        params,
        query: url.searchParams,
        cred,
        requestId,
        idempotencyKey: rawKey,
        body,
        agent: req.headers.get('user-agent') ?? undefined,
        cookieHeader: req.headers.get('cookie'),
      });
      if (out.errorCode) errorCode = out.errorCode;
      if (out.extraCookies) authCookies.push(...out.extraCookies);
      if (out.redirect) return redirect(out.redirect);
      if (out.setSession)
        cookies.push(setSessionCookie(out.setSession.tripId, out.setSession.token, deps.secureCookies));
      else if (out.clearSession) cookies.push(clearSessionCookie(out.clearSession, deps.secureCookies));
      else if (cred.sessionToken && tripId)
        cookies.push(setSessionCookie(tripId, cred.sessionToken, deps.secureCookies)); // phiên trượt 90 ngày: làm mới cookie khi còn dùng
      return respond(out.status ?? 200, out.body);
    } catch (err) {
      const { status: st, body } = toErrorResponse(err, requestId);
      errorCode = body.error.code;
      if (!(err instanceof AppError)) {
        const e = err as { name?: string; code?: string };
        cause = { name: e?.name ?? 'Error', ...(e?.code ? { code: String(e.code) } : {}) };
      } // không ghi message: thông báo của cơ sở dữ liệu có thể chứa dữ liệu người dùng
      const extra: Record<string, string> = {};
      if (errorCode === 'ERR_RATE_LIMIT' && body.error.details?.retryAfterSec)
        extra['retry-after'] = String(body.error.details.retryAfterSec);
      cookies.length = 0;
      return respond(st, body, extra);
    } finally {
      const level =
        errorCode === 'ERR_LEDGER_INVARIANT'
          ? 'alert'
          : status >= 500
            ? 'error'
            : status >= 400 || errorCode
              ? 'warn'
              : 'info';
      deps.log({
        time: new Date().toISOString(),
        level,
        requestId,
        route,
        useCase,
        ...(tripId ? { tripId } : {}),
        status,
        ...(errorCode ? { errorCode } : {}),
        durationMs: Date.now() - started,
        ...(cause ? { cause } : {}),
      });
    }
  };
}

async function readJson(req: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const text = await req.text();
  if (text.trim() === '') return undefined;
  if (Buffer.byteLength(text) > maxBytes) throw new AppError('ERR_VALIDATION', 'Nội dung quá lớn.');
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json'))
    throw new AppError('ERR_VALIDATION', 'Content-Type phải là application/json.');
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError('ERR_VALIDATION', 'JSON không hợp lệ.');
  }
}
