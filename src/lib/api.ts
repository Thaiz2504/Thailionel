// Bộ gọi API cho giao diện (chạy ở trình duyệt hoặc server component). Không import gì từ src/server ngoài kiểu.
// Lỗi luôn thành ApiError có `code` (mã trong danh mục lỗi): giao diện rẽ nhánh theo `code`, không theo `message`.
import type { ErrorCode } from '../server/errors.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'ERR_NETWORK';
  readonly details?: Record<string, unknown>;
  readonly requestId?: string;
  constructor(
    status: number,
    code: ApiError['code'],
    message: string,
    details?: Record<string, unknown>,
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
  /** Thời gian nên chờ trước khi thử lại (giây) khi bị giới hạn tần suất. */
  get retryAfterSec(): number | undefined {
    const v = this.details?.retryAfterSec;
    return typeof v === 'number' ? v : undefined;
  }
}

export type ApiOptions = {
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

/** Khóa chống gửi trùng. Tạo MỘT LẦN khi mở biểu mẫu và dùng lại cho mọi lần bấm gửi lại cùng biểu mẫu đó. */
export const newIdempotencyKey = (): string => globalThis.crypto.randomUUID();

/**
 * Gọi API của ứng dụng. Cookie phiên đi kèm tự động (cùng nguồn). Không cần và không nên tự gắn Origin.
 * 401 ERR_UNAUTHENTICATED nghĩa là cần đăng nhập: giao diện chuyển tới /login?next=<trang hiện tại>.
 */
export async function api<T>(method: string, path: string, opts: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
  const controller = new AbortController();
  const cancel = () => controller.abort(opts.signal?.reason);
  if (opts.signal?.aborted) cancel();
  else opts.signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(
    () => controller.abort(new DOMException('Request timed out', 'TimeoutError')),
    opts.timeoutMs ?? 20_000,
  );
  let res: Response;
  let text: string;
  try {
    res = await (opts.fetch ?? fetch)(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
    text = await res.text();
  } catch (e) {
    if (opts.signal?.aborted) throw opts.signal.reason;
    if (controller.signal.aborted)
      throw new ApiError(
        0,
        'ERR_NETWORK',
        'Yêu cầu mất quá nhiều thời gian. Hãy kiểm tra kết quả trước khi thử lại.',
      );
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'ERR_NETWORK', 'Không kết nối được, hãy kiểm tra mạng.');
  } finally {
    clearTimeout(timeout);
    opts.signal?.removeEventListener('abort', cancel);
  }
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    if (res.ok)
      throw new ApiError(
        res.status,
        'ERR_INTERNAL',
        'Phản hồi không hợp lệ. Hãy tải lại dữ liệu để kiểm tra kết quả.',
        undefined,
        res.headers.get('x-request-id') ?? undefined,
      );
  }
  if (res.ok) return json as T;
  const err = (
    json as
      | { error?: { code?: string; message?: string; details?: Record<string, unknown>; requestId?: string } }
      | undefined
  )?.error;
  throw new ApiError(
    res.status,
    (err?.code as ErrorCode | undefined) ?? 'ERR_INTERNAL',
    err?.message ?? 'Có lỗi xảy ra, hãy thử lại.',
    err?.details,
    err?.requestId ?? res.headers.get('x-request-id') ?? undefined,
  );
}

export const get = <T>(path: string, o?: ApiOptions) => api<T>('GET', path, o);
export const post = <T>(path: string, body?: unknown, o?: ApiOptions) =>
  api<T>('POST', path, { ...o, body: body ?? {} });
export const put = <T>(path: string, body: unknown, o?: ApiOptions) => api<T>('PUT', path, { ...o, body });
export const patch = <T>(path: string, body: unknown, o?: ApiOptions) =>
  api<T>('PATCH', path, { ...o, body });
export const del = <T>(path: string, body?: unknown, o?: ApiOptions) =>
  api<T>('DELETE', path, { ...o, body: body ?? {} });
