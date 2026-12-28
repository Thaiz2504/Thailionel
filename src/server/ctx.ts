import type { Pool } from 'pg';
// Dịch vụ xác thực bên ngoài (Supabase Auth). Việc xóa người dùng ở đó phải chạy lại được an toàn (UC-17).
export type AuthAdmin = { deleteUser(userId: string): Promise<void> };
export type Ctx = { pool: Pool; now: () => Date; inviteSecret: string; authAdmin?: AuthAdmin };
// Danh tính do tầng http dựng: userId từ phiên đăng nhập tổ chức, sessionToken từ cookie ck_s_<mã kèo>.
export type Credentials = { userId?: string; sessionToken?: string };
