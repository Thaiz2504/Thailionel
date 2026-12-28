import { proxyHops } from './http/client-ip.ts';
import { readAuthEmailConfig } from './auth/email.ts';

export function releaseIssues(env: Record<string, string | undefined>) {
  const errors: string[] = [];
  const warnings: string[] = [];
  try {
    const url = new URL(env.APP_ORIGIN ?? '');
    if (
      url.protocol !== 'https:' ||
      url.origin !== env.APP_ORIGIN ||
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      throw new Error();
  } catch {
    errors.push('APP_ORIGIN cần tên miền HTTPS chính thức, không có đường dẫn hoặc dấu / cuối.');
  }
  try {
    const db = new URL(env.DATABASE_URL ?? '');
    if (
      !['postgresql:', 'postgres:'].includes(db.protocol) ||
      !db.hostname ||
      db.pathname.length < 2 ||
      !['require', 'verify-full', 'verify-ca'].includes(db.searchParams.get('sslmode') ?? '')
    )
      throw new Error();
  } catch {
    errors.push('Kiểm tra DATABASE_URL PostgreSQL và sslmode.');
  }
  if (env.AUTH_PROVIDER !== 'neon') errors.push('Bản phát hành này cần AUTH_PROVIDER=neon.');
  if (env.APP_MAINTENANCE === '1') errors.push('Ứng dụng đang bảo trì.');
  for (const key of ['INVITE_SECRET', 'BETTER_AUTH_SECRET']) {
    if ((env[key]?.trim().length ?? 0) < 32) errors.push(key + ' cần ít nhất 32 ký tự.');
  }
  if (env.INVITE_SECRET && env.INVITE_SECRET === env.BETTER_AUTH_SECRET)
    errors.push('Hai khóa bí mật phải độc lập.');
  try {
    if (!proxyHops(env.TRUSTED_PROXY_HOPS)) errors.push('Xác minh proxy tin cậy trước khi giới hạn theo IP.');
  } catch {
    errors.push('TRUSTED_PROXY_HOPS không hợp lệ.');
  }
  try {
    if (!readAuthEmailConfig(env))
      (env.AUTH_REQUIRE_EMAIL_VERIFICATION === '0' ? warnings : errors).push(
        'Chưa cấu hình gửi thư và khôi phục mật khẩu.',
      );
  } catch {
    errors.push('AUTH_EMAIL_PROVIDER không hợp lệ.');
  }
  if (env.AUTH_REQUIRE_EMAIL_VERIFICATION === '0')
    warnings.push('Đang tắt xác minh email theo cấu hình hiện tại.');
  return { errors, warnings };
}
