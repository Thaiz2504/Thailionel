// Giao diện tối thiểu tới dịch vụ xác thực bên ngoài (Supabase Auth). Phần còn lại của hệ thống chỉ biết giao diện này.
export type SessionTokens = { accessToken: string; refreshToken: string; expiresIn: number };
export type VerifiedSession = SessionTokens & { userId: string };
export type AuthCapabilities = { emailVerification: boolean; emailLogin: boolean; passwordRecovery: boolean };

export type AuthService = {
  accountSession?(token: string): Promise<{ id: string; userId: string } | null>;
  changePassword?(token: string, currentPassword: string, newPassword: string): Promise<void>;
  sendVerification?(email: string): Promise<void>;
  capabilities?: AuthCapabilities;
  signInPassword?(email: string, password: string, agent?: string): Promise<VerifiedSession | null>;
  signUpPassword?(
    email: string,
    password: string,
    redirectTo: string,
    agent?: string,
  ): Promise<VerifiedSession | null>;
  sendPasswordRecovery?(email: string, redirectTo: string): Promise<void>;
  sendPasswordRecoveryCode?(email: string): Promise<void>;
  resetPasswordWithCode?(email: string, code: string, password: string): Promise<void>;
  verifyRecoveryToken?(tokenHash: string): Promise<VerifiedSession | null>;
  updatePassword?(accessToken: string, password: string): Promise<void>;
  /** Nhà cung cấp dùng token khôi phục một lần thay vì tạo phiên đăng nhập từ liên kết. */
  resetPasswordWithToken?(token: string, password: string): Promise<void>;
  /** Gửi liên kết đăng nhập. Tài khoản được tạo ở lần đầu. Không tiết lộ email đã có tài khoản hay chưa. */
  sendEmailLink(email: string, redirectTo: string): Promise<void>;
  /** Đổi token_hash trong liên kết lấy phiên. null nếu liên kết hết hạn, đã dùng hoặc sai. */
  verifyEmailToken(tokenHash: string): Promise<VerifiedSession | null>;
  /** Đổi mã trong email lấy phiên. null nếu mã không còn hiệu lực hoặc sai. */
  verifyEmailCode(email: string, code: string): Promise<VerifiedSession | null>;
  /** Kiểm tra access token. null nếu không hợp lệ hoặc hết hạn. */
  getUser(accessToken: string): Promise<{ userId: string } | null>;
  /** Đổi refresh token lấy phiên mới (token cũ bị vô hiệu). null nếu không hợp lệ. */
  refresh(refreshToken: string): Promise<VerifiedSession | null>;
  /** Hủy phiên đăng nhập hiện tại ở dịch vụ xác thực. Cố gắng hết sức: không bao giờ ném lỗi (cookie vẫn bị xóa dù thất bại). */
  signOut(accessToken: string): Promise<void>;
  /** Xóa người dùng. Phải gọi lại được an toàn: người dùng đã xóa coi như thành công (UC-17). */
  deleteUser(userId: string): Promise<void>;
};

// RATE_LIMIT: dịch vụ yêu cầu chờ (A2). FAILED: lỗi mạng hoặc lỗi phía dịch vụ.
export class AuthServiceError extends Error {
  readonly kind: 'RATE_LIMIT' | 'FAILED' | 'PASSWORD_REJECTED' | 'INVALID_CREDENTIALS' | 'ACCOUNT_EXISTS';
  constructor(kind: AuthServiceError['kind'], message: string) {
    super(message);
    this.name = 'AuthServiceError';
    this.kind = kind;
  }
}
