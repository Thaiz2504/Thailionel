// Danh mục mã lỗi duy nhất (tab 6, "Danh mục mã lỗi"). Thêm mã mới phải sửa tài liệu cùng lúc.
export const ERRORS = {
  ERR_VALIDATION: 400,
  ERR_AUTH_LINK: 400,
  ERR_RECOVERY_INVALID: 400,
  ERR_UNAUTHENTICATED: 401,
  ERR_FORBIDDEN: 403,
  ERR_NOT_FOUND: 404,
  ERR_LINK_INVALID: 404,
  ERR_STATE: 409,
  ERR_VERSION: 409,
  ERR_IDEMPOTENCY: 409,
  ERR_TRIP_FULL: 409,
  ERR_NAME_TAKEN: 409,
  ERR_JOIN_CLOSED: 409,
  ERR_DEADLINE_PASSED: 409,
  ERR_NO_BALLOT: 409,
  ERR_CONFIRM_REQUIRED: 409,
  ERR_OVER_BALANCE: 409,
  ERR_HAS_BALANCE: 409,
  ERR_HAS_BALLOTS: 409,
  ERR_ACTIVE_TRIPS: 409,
  ERR_MEMBER_INACTIVE: 409,
  ERR_RATE_LIMIT: 429,
  ERR_INTERNAL: 500,
  ERR_LEDGER_INVARIANT: 500,
  ERR_EMAIL_SEND: 502,
} as const;

export type ErrorCode = keyof typeof ERRORS;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown>;
  constructor(code: ErrorCode, message?: string, details?: Record<string, unknown>) {
    super(message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
  get status(): number {
    return ERRORS[this.code];
  }
}

export type ErrorBody = {
  error: { code: ErrorCode; message: string; details?: Record<string, unknown>; requestId: string };
};

// Lỗi lạ không bao giờ lộ nội dung ra ngoài: đổi thành ERR_INTERNAL.
export function toErrorResponse(err: unknown, requestId: string): { status: number; body: ErrorBody } {
  if (err instanceof AppError) {
    return {
      status: err.status,
      body: {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
          requestId,
        },
      },
    };
  }
  return {
    status: ERRORS.ERR_INTERNAL,
    body: { error: { code: 'ERR_INTERNAL', message: 'Có lỗi hệ thống.', requestId } },
  };
}
