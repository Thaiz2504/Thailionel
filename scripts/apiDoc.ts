// Sinh docs/API.md từ bảng route và danh mục lỗi trong code, để tài liệu không bao giờ lệch.
// Cập nhật: npm run docs:api. Test tests/unit/apiDoc.test.ts báo đỏ nếu quên chạy lệnh này.
import { ROUTES } from '../src/server/http/routes.ts';
import { ERRORS } from '../src/server/errors.ts';
import { LIMITS } from '../src/server/http/rateLimit.ts';
import { pathToFileURL } from 'node:url';

const WHO = {
  none: 'Không cần',
  user: 'Người tổ chức (đăng nhập)',
  any: 'Tổ chức hoặc thành viên (use case tự kiểm quyền)',
} as const;
const RATE: Record<string, string> = {
  none: '—',
  link: `${LIMITS.link.limit}/phút/IP`,
  recovery: `${LIMITS.recovery.limit}/phút/IP`,
  write: `${LIMITS.write.limit}/phút/người`,
};
const ROUTE_RATE: Record<string, string> = {
  '/api/auth/email-link': `${LIMITS.emailLink.limit}/giờ/(email+IP), ${LIMITS.emailLinkIp.limit}/giờ/IP`,
  '/api/auth/email-verify': `${LIMITS.emailVerifyIp.limit}/15 phút/IP, ${LIMITS.emailVerifyAddress.limit}/15 phút/email khi nhập mã`,
  '/api/auth/login': `${LIMITS.emailVerifyIp.limit}/15 phút/IP, ${LIMITS.emailVerifyAddress.limit}/15 phút/email`,
  '/api/auth/register': `${LIMITS.emailLink.limit}/giờ/(email+IP), ${LIMITS.emailLinkIp.limit}/giờ/IP`,
  '/api/auth/password-recovery': `${LIMITS.emailLink.limit}/giờ/(email+IP), ${LIMITS.emailLinkIp.limit}/giờ/IP; mã OTP thêm ${LIMITS.passwordResetSend.limit}/phút/email`,
  '/api/auth/password-reset-code': `${LIMITS.emailVerifyIp.limit}/15 phút/IP, ${LIMITS.emailVerifyAddress.limit}/15 phút/email; mã khóa sau 3 lần sai`,
};

export function renderApiDoc(): string {
  const rows = ROUTES.map((r) => {
    const extra = ROUTE_RATE[r.path] ?? RATE[r.rate]!;
    return `| \`${r.method}\` | \`${r.path}\` | ${r.name} | ${WHO[r.identity]} | ${extra} |`;
  });
  const errs = Object.entries(ERRORS).map(([code, st]) => `| \`${code}\` | ${st} |`);
  return `<!-- TẠO TỰ ĐỘNG bởi scripts/apiDoc.ts. Đừng sửa tay: chạy \`npm run docs:api\`. -->
# API

Mọi đường dẫn nằm dưới cùng một gốc (\`APP_ORIGIN\`). Chi tiết hành vi từng use case: tab "Đặc tả Use Case" trong tài liệu thiết kế. Hình dạng dữ liệu vào: \`src/shared/schemas/*.ts\` (zod, \`.strict()\`: trường thừa bị từ chối).

## Quy ước chung
- Thân và phản hồi là JSON. Thành công trả thẳng kết quả use case (\`POST /api/trips\` trả 201, còn lại 200).
- Lỗi: \`{ "error": { "code", "message", "details"?, "requestId" } }\`, kèm header \`x-request-id\`. Giao diện nên rẽ nhánh theo \`code\`, không theo \`message\`.
- Mọi yêu cầu đổi dữ liệu (không phải GET) phải có header \`Origin\` đúng bằng \`APP_ORIGIN\`, nếu không 403 \`ERR_FORBIDDEN\`. Trình duyệt tự gắn khi gọi \`fetch\` cùng nguồn.
- Thân tối đa 64 KB. \`Content-Type: application/json\`. Sai là 400 \`ERR_VALIDATION\`.
- \`Idempotency-Key\` (1–200 ký tự ASCII in được) bắt buộc khi tạo kèo, tham gia, thêm khoản chi hoặc tạo ghi nhận trả tiền. Gửi lại cùng khóa và nội dung trả kết quả cũ. Thiếu khóa hoặc sai dạng trả 400 \`ERR_VALIDATION\`.
- Danh tính: người tổ chức bằng cookie \`ck_at\`/\`ck_rt\` (do \`POST /api/auth/email-verify\` đặt); thành viên bằng cookie \`ck_s_<mã kèo>\` (do \`join\`/\`redeem\` đặt). Tất cả HttpOnly: JavaScript phía trình duyệt không đọc được và không cần đọc.
- Kèo không tồn tại và kèo không thuộc về người gọi cho cùng kết quả (401 nếu chưa đăng nhập, 404 nếu đã đăng nhập).

## Route
| Phương thức | Đường dẫn | Use case | Danh tính route nhận | Giới hạn tần suất |
|---|---|---|---|---|
${rows.join('\n')}

Cột danh tính chỉ nói route đọc loại danh tính nào; việc ai được phép làm gì (ví dụ chỉ người tổ chức mới mở bình chọn) do chính sách trong từng use case quyết định, xem đặc tả. Người gọi chưa xác định danh tính bị giới hạn tần suất theo IP.

## Email và mật khẩu

- POST /api/auth/login nhận email, password và next tùy chọn; trả redirectTo và cookie HttpOnly khi hợp lệ. Đăng nhập sai trả thông báo chung.
- POST /api/auth/register nhận email, password (8–128 ký tự) và next. Trả sent: true nếu cần xác nhận email; khi nhà cung cấp bật tự xác nhận, trả redirectTo và cookie phiên.
- POST /api/auth/password-recovery nhận email và next, luôn trả thông báo gửi chung khi nhà cung cấp chấp nhận yêu cầu.
- Với Neon, password-recovery trả sent: true, method: code. Mã 6 số có hiệu lực 10 phút, lưu dạng băm, không tạo tài khoản cho email chưa đăng ký. Thiếu cấu hình gửi thư trả ERR_EMAIL_SEND.
- POST /api/auth/password-reset-code nhận email, code (chuỗi đúng 6 số), password (8–128 ký tự), next tùy chọn. Mã phải đúng, còn hạn, chưa dùng và chưa bị khóa vì đoán sai. Thành công trả done: true, thu hồi phiên cũ và xóa cookie đăng nhập; người dùng đăng nhập lại bằng mật khẩu mới. Mã sai trả ERR_RECOVERY_INVALID, không thay mật khẩu.
- GET /auth/callback với type=recovery chỉ đưa tới trang đặt mật khẩu, không tiêu thụ token. POST /api/auth/recovery-verify nhận tokenHash và cấp cookie sau xác nhận chủ động.
- POST /api/auth/password-update nhận password mới và next. Route tự kiểm tra access cookie qua nhà cung cấp trước khi đổi mật khẩu; không nhận access token từ thân JSON.
- Trình duyệt không lưu mật khẩu/token phiên vào localStorage hoặc sessionStorage. Gửi liên kết/xác nhận email cũ tiếp tục được hỗ trợ.

## Phần chia khoản chi (UC-12)

- POST expenses và PATCH expenses/:expenseId giữ participantIds. Không gửi shares để chia đều theo thứ tự vào nhóm.
- Để chia theo số tiền riêng, gửi thêm shares: [{ memberId, shareVnd }]. Danh sách phải khớp đúng participantIds, không trùng; mỗi số tiền là số nguyên từ 0 đến 1 tỷ VND, tổng phải bằng amountVnd.
- Sai tổng hoặc sai người chịu trả ERR_VALIDATION; thay đổi số dư hồ sơ ngừng hoạt động vẫn bị chặn theo UC-12.
- GET expenses trả shares đã lưu và splitMode (EQUAL hoặc CUSTOM) được nhận diện từ phần chia. Khi sửa, giữ các shares đã lưu nếu muốn giữ cách chia riêng.
- Đảo thứ tự participantIds hoặc shares không làm đổi nội dung khóa chống gửi trùng; đổi số tiền hay người chịu thì là nội dung khác.

## Mã lỗi
| Mã | HTTP |
|---|---|
${errs.join('\n')}
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(new URL('../docs/API.md', import.meta.url), renderApiDoc());
  console.log('Đã ghi docs/API.md');
}
