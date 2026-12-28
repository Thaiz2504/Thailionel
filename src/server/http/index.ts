import { clientIp, proxyHops } from './client-ip.ts';
import pg from 'pg';
import { AuthServiceError, type AuthService } from '../auth/service.ts';
import { supabaseAuthService } from '../auth/supabase.ts';
import { neonAuthService } from '../auth/neon.ts';
import { configuredAuthMailer, readAuthEmailConfig } from '../auth/email.ts';
import { createHandler } from './handler.ts';
import { pgRateLimiter } from './rateLimit.ts';
import { sessionAuthProvider } from './sessionAuth.ts';

function need(key: string, fallback?: string): string {
  const value = process.env[key] || (fallback ? process.env[fallback] : undefined);
  if (!value) throw new Error(`Thiếu biến môi trường ${key}`);
  return value;
}

// Nối thật với môi trường chạy (xem .env.example). Truyền authService để thay Supabase khi thử nghiệm.
export function createAppHandler(
  overrides: { authService?: AuthService } = {},
): (req: Request) => Promise<Response> {
  const pool = new pg.Pool({
    connectionString: need('DATABASE_URL'),
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
  });
  const now = () => new Date();
  const appOrigin = need('APP_ORIGIN');
  const secure = appOrigin.startsWith('https://');
  const provider = process.env.AUTH_PROVIDER || 'supabase';
  const emailConfig = readAuthEmailConfig();
  const emailEnabled = !!emailConfig;
  if (!['supabase', 'neon'].includes(provider)) throw new Error('AUTH_PROVIDER không hợp lệ.');
  const authService =
    overrides.authService ??
    (provider === 'neon'
      ? neonAuthService({
          pool,
          origin: appOrigin,
          secret: need('BETTER_AUTH_SECRET'),
          requireEmailVerification: process.env.AUTH_REQUIRE_EMAIL_VERIFICATION !== '0',
          emailEnabled,
          sendMail: emailConfig
            ? configuredAuthMailer(emailConfig)
            : async () => {
                throw new AuthServiceError('FAILED', 'Gửi email chưa được cấu hình.');
              },
        })
      : supabaseAuthService({
          url: need('SUPABASE_URL'),
          anonKey: need('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY'),
          serviceRoleKey: need('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'),
        }));
  const hops = proxyHops(process.env.TRUSTED_PROXY_HOPS);
  return createHandler({
    getIp: (request) => clientIp(request, hops),
    ctx: { pool, now, inviteSecret: need('INVITE_SECRET'), authAdmin: authService },
    auth: sessionAuthProvider(authService, secure),
    authService,
    limiter: pgRateLimiter(pool, now),
    appOrigin,
    secureCookies: secure,
    log: (line) => console.log(JSON.stringify(line)),
  });
}

let shared: ((req: Request) => Promise<Response>) | undefined;
/** Một handler dùng chung cho cả process (một pool kết nối). */
export const getAppHandler = (): ((req: Request) => Promise<Response>) => {
  // Stop all API requests during cutover, including GETs that touch guest sessions.
  if (process.env.APP_MAINTENANCE === '1')
    return async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 'ERR_INTERNAL',
            message: 'Trang web đang chuyển dữ liệu. Bạn vui lòng quay lại sau ít phút.',
          },
        }),
        {
          status: 503,
          headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' },
        },
      );
  return (shared ??= createAppHandler());
};
