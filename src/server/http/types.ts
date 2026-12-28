import type { Ctx } from '../ctx.ts';
import type { AuthService } from '../auth/service.ts';
import type { RateLimiter } from './rateLimit.ts';

// Danh tính người tổ chức (đăng nhập email, UC-01). Tầng này chỉ cần biết userId, không biết Supabase.
// setCookies: cookie phải gửi kèm phản hồi (phiên vừa được làm mới, hoặc phiên hỏng cần xóa). Luôn gửi, kể cả khi phản hồi là lỗi,
// vì refresh token xoay vòng: làm mất cookie mới là làm người dùng bị đăng xuất.
export type AuthProvider = {
  identify(req: Request): Promise<{ userId?: string; setCookies?: string[] } | undefined>;
};

export type LogLine = {
  time: string;
  level: 'info' | 'warn' | 'error' | 'alert';
  requestId: string;
  route: string;
  useCase: string;
  tripId?: string;
  status: number;
  errorCode?: string;
  durationMs: number;
  cause?: { name: string; code?: string };
};

export type HttpDeps = {
  ctx: Ctx;
  auth: AuthProvider;
  /** Dịch vụ xác thực cho UC-01 (gửi liên kết, callback). Thiếu thì các route đăng nhập trả ERR_INTERNAL. */
  authService?: AuthService;
  limiter: RateLimiter;
  /** Origin duy nhất được phép gửi yêu cầu đổi dữ liệu, ví dụ https://chotkeo.example */
  appOrigin: string;
  /** Đặt cờ Secure cho cookie. Bật ở môi trường https. */
  secureCookies: boolean;
  log: (line: LogLine) => void;
  /** Lấy IP người gọi. Chỉ tin header chuyển tiếp khi chạy sau proxy của nền tảng. */
  getIp?: (req: Request) => string;
};
