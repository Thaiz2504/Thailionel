import type { Pool } from 'pg';
import { AppError } from '../errors.ts';
import { sha256hex } from '../security/tokens.ts';

export type RateResult = { ok: boolean; retryAfterSec: number };
export type RateLimiter = { hit(key: string, limit: number, windowMs: number): Promise<RateResult> };

// Giới hạn đề xuất trong tài liệu (tab 6).
export const LIMITS = {
  link: { limit: 30, windowMs: 60_000 }, // xem hoặc tham gia bằng link: mỗi IP
  recovery: { limit: 10, windowMs: 60_000 }, // dùng link khôi phục: mỗi IP
  write: { limit: 60, windowMs: 60_000 }, // thao tác ghi khác: mỗi người
  emailLink: { limit: 5, windowMs: 3_600_000 }, // gửi email đăng nhập: mỗi cặp email và IP (UC-01)
  emailLinkIp: { limit: 30, windowMs: 3_600_000 }, // trần riêng theo IP, để không dùng một IP gửi thư tới vô số địa chỉ
  emailVerifyIp: { limit: 30, windowMs: 900_000 },
  emailVerifyAddress: { limit: 8, windowMs: 900_000 },
  passwordResetSend: { limit: 1, windowMs: 60_000 },
} as const;

// Cửa sổ cố định, đếm nguyên tử bằng một câu upsert trong PostgreSQL. Khóa được băm trước khi lưu.
export function pgRateLimiter(pool: Pool, now: () => Date): RateLimiter {
  return {
    async hit(key, limit, windowMs) {
      const t = now().getTime();
      const start = Math.floor(t / windowMs) * windowMs;
      const r = await pool.query<{ hits: number }>(
        `insert into rate_limits (bucket_hash, window_start, hits) values ($1, $2, 1)
         on conflict (bucket_hash, window_start) do update set hits = rate_limits.hits + 1 returning hits`,
        [sha256hex(key).slice(0, 32), new Date(start)],
      );
      const hits = r.rows[0]!.hits;
      if (hits === 1)
        await pool
          .query('delete from rate_limits where window_start < $1', [new Date(t - 86_400_000)])
          .catch(() => {}); // dọn dần, không chặn yêu cầu
      return { ok: hits <= limit, retryAfterSec: Math.max(1, Math.ceil((start + windowMs - t) / 1000)) };
    },
  };
}

export async function enforceRate(
  limiter: RateLimiter,
  key: string,
  rule: { limit: number; windowMs: number },
): Promise<void> {
  const r = await limiter.hit(key, rule.limit, rule.windowMs);
  if (!r.ok)
    throw new AppError('ERR_RATE_LIMIT', 'Thao tác quá nhanh, hãy thử lại sau.', {
      retryAfterSec: r.retryAfterSec,
    });
}
