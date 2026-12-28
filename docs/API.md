<!-- TẠO TỰ ĐỘNG bởi scripts/apiDoc.ts. Đừng sửa tay: chạy `npm run docs:api`. -->
# API

Mọi đường dẫn nằm dưới cùng một gốc (`APP_ORIGIN`). Chi tiết hành vi từng use case: tab "Đặc tả Use Case" trong tài liệu thiết kế. Hình dạng dữ liệu vào: `src/shared/schemas/*.ts` (zod, `.strict()`: trường thừa bị từ chối).

## Quy ước chung
- Thân và phản hồi là JSON. Thành công trả thẳng kết quả use case (`POST /api/trips` trả 201, còn lại 200).
- Lỗi: `{ "error": { "code", "message", "details"?, "requestId" } }`, kèm header `x-request-id`. Giao diện nên rẽ nhánh theo `code`, không theo `message`.
- Mọi yêu cầu đổi dữ liệu (không phải GET) phải có header `Origin` đúng bằng `APP_ORIGIN`, nếu không 403 `ERR_FORBIDDEN`. Trình duyệt tự gắn khi gọi `fetch` cùng nguồn.
- Thân tối đa 64 KB. `Content-Type: application/json`. Sai là 400 `ERR_VALIDATION`.
- `Idempotency-Key` (1–200 ký tự ASCII in được) bắt buộc khi tạo kèo, tham gia, thêm khoản chi hoặc tạo ghi nhận trả tiền. Gửi lại cùng khóa và nội dung trả kết quả cũ. Thiếu khóa hoặc sai dạng trả 400 `ERR_VALIDATION`.
- Danh tính: người tổ chức bằng cookie `ck_at`/`ck_rt` (do `POST /api/auth/email-verify` đặt); thành viên bằng cookie `ck_s_<mã kèo>` (do `join`/`redeem` đặt). Tất cả HttpOnly: JavaScript phía trình duyệt không đọc được và không cần đọc.
- Kèo không tồn tại và kèo không thuộc về người gọi cho cùng kết quả (401 nếu chưa đăng nhập, 404 nếu đã đăng nhập).

## Route
| Phương thức | Đường dẫn | Use case | Danh tính route nhận | Giới hạn tần suất |
|---|---|---|---|---|
| `GET` | `/api/auth/capabilities` | Available account methods | Không cần | — |
| `POST` | `/api/auth/password-reset-code` | Reset password with email OTP | Không cần | 30/15 phút/IP, 8/15 phút/email; mã khóa sau 3 lần sai |
| `POST` | `/api/auth/password-reset-token` | Reset password with one-time provider token | Không cần | 10/phút/IP |
| `POST` | `/api/auth/login` | Password login | Không cần | 30/15 phút/IP, 8/15 phút/email |
| `POST` | `/api/auth/register` | Password registration | Không cần | 5/giờ/(email+IP), 30/giờ/IP |
| `POST` | `/api/auth/password-recovery` | Request password recovery | Không cần | 5/giờ/(email+IP), 30/giờ/IP; mã OTP thêm 1/phút/email |
| `POST` | `/api/auth/recovery-verify` | Verify password recovery | Không cần | 10/phút/IP |
| `POST` | `/api/auth/password-update` | Update password with valid session cookie | Không cần | 10/phút/IP |
| `GET` | `/api/account` | Account profile and sessions | Người tổ chức (đăng nhập) | — |
| `PUT` | `/api/account` | Update personal profile | Người tổ chức (đăng nhập) | 60/phút/người |
| `POST` | `/api/account/sessions` | Revoke account sessions | Người tổ chức (đăng nhập) | 60/phút/người |
| `POST` | `/api/account/password` | Change password and end sessions | Người tổ chức (đăng nhập) | 60/phút/người |
| `POST` | `/api/account/verify` | Send account verification OTP | Người tổ chức (đăng nhập) | 60/phút/người |
| `POST` | `/api/trips` | UC-02 createTrip | Người tổ chức (đăng nhập) | 60/phút/người |
| `GET` | `/api/trips` | UC-06 listMyTrips | Người tổ chức (đăng nhập) | — |
| `GET` | `/api/trips/:tripId` | UC-06 getOverview | Tổ chức hoặc thành viên (use case tự kiểm quyền) | — |
| `POST` | `/api/trips/:tripId/itinerary` | Change daily itinerary | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `PATCH` | `/api/trips/:tripId` | UC-18 adjustTrip | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `DELETE` | `/api/trips/:tripId/poll` | UC-18 cancelPoll | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `GET` | `/api/trips/:tripId/invite` | UC-03 getInvite | Tổ chức hoặc thành viên (use case tự kiểm quyền) | — |
| `PATCH` | `/api/trips/:tripId/invite` | UC-03 setInviteEnabled | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/invite/rotate` | UC-03 rotateInvite | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `GET` | `/api/invites/:token` | UC-04 getInviteInfo | Không cần | 30/phút/IP |
| `POST` | `/api/invites/:token/join` | UC-04 joinTrip | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 30/phút/IP |
| `POST` | `/api/trips/:tripId/members/:memberId/recovery-links` | UC-05 createRecoveryLink | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/recovery/redeem` | UC-05 redeemRecoveryLink | Không cần | 10/phút/IP |
| `DELETE` | `/api/trips/:tripId/me/recovery-notice` | UC-05 dismissRecoveryNotice | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `PUT` | `/api/trips/:tripId/me/availability` | UC-07 setAvailability | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/poll` | UC-08 openPoll | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `PUT` | `/api/trips/:tripId/me/ballot` | UC-09 submitBallot | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/finalize` | UC-10 finalizeTrip | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `PUT` | `/api/trips/:tripId/me/participation` | UC-11 setParticipation | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `GET` | `/api/trips/:tripId/expenses` | UC-12 getExpenses | Tổ chức hoặc thành viên (use case tự kiểm quyền) | — |
| `POST` | `/api/trips/:tripId/expenses` | UC-12 createExpense | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `PATCH` | `/api/trips/:tripId/expenses/:expenseId` | UC-12 updateExpense | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `DELETE` | `/api/trips/:tripId/expenses/:expenseId` | UC-12 deleteExpense | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `GET` | `/api/trips/:tripId/expenses/:expenseId/receipt` | View expense receipt | Tổ chức hoặc thành viên (use case tự kiểm quyền) | — |
| `PUT` | `/api/trips/:tripId/expenses/:expenseId/receipt` | Save or remove receipt | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `PUT` | `/api/trips/:tripId/budget` | Set trip budget | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `PUT` | `/api/trips/:tripId/me/payout` | Update own transfer details | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `GET` | `/api/trips/:tripId/balances` | UC-13 getBalances | Tổ chức hoặc thành viên (use case tự kiểm quyền) | — |
| `POST` | `/api/trips/:tripId/settlements` | UC-14 createSettlement | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/settlements/:settlementId/confirm` | UC-14 confirmSettlement | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/settlements/:settlementId/reject` | UC-14 rejectSettlement | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/settlements/:settlementId/cancel` | UC-14 cancelSettlement | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `DELETE` | `/api/trips/:tripId/members/:memberId` | UC-15 removeMember | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/close` | UC-16 closeTrip | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/cancel` | UC-16 cancelTrip | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `POST` | `/api/trips/:tripId/me/anonymize` | UC-17 anonymizeSelf | Tổ chức hoặc thành viên (use case tự kiểm quyền) | 60/phút/người |
| `DELETE` | `/api/account` | UC-17 deleteAccount | Người tổ chức (đăng nhập) | 60/phút/người |
| `POST` | `/api/auth/email-link` | UC-01 sendEmailLink | Không cần | 5/giờ/(email+IP), 30/giờ/IP |
| `POST` | `/api/auth/email-verify` | UC-01 verifyEmail | Không cần | 30/15 phút/IP, 8/15 phút/email khi nhập mã |
| `POST` | `/api/auth/logout` | UC-01 logout | Không cần | — |
| `GET` | `/api/health` | health | Không cần | — |
| `GET` | `/auth/callback` | UC-01 authCallback | Không cần | 30/phút/IP |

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
| `ERR_VALIDATION` | 400 |
| `ERR_AUTH_LINK` | 400 |
| `ERR_RECOVERY_INVALID` | 400 |
| `ERR_UNAUTHENTICATED` | 401 |
| `ERR_FORBIDDEN` | 403 |
| `ERR_NOT_FOUND` | 404 |
| `ERR_LINK_INVALID` | 404 |
| `ERR_STATE` | 409 |
| `ERR_VERSION` | 409 |
| `ERR_IDEMPOTENCY` | 409 |
| `ERR_TRIP_FULL` | 409 |
| `ERR_NAME_TAKEN` | 409 |
| `ERR_JOIN_CLOSED` | 409 |
| `ERR_DEADLINE_PASSED` | 409 |
| `ERR_NO_BALLOT` | 409 |
| `ERR_CONFIRM_REQUIRED` | 409 |
| `ERR_OVER_BALANCE` | 409 |
| `ERR_HAS_BALANCE` | 409 |
| `ERR_HAS_BALLOTS` | 409 |
| `ERR_ACTIVE_TRIPS` | 409 |
| `ERR_MEMBER_INACTIVE` | 409 |
| `ERR_RATE_LIMIT` | 429 |
| `ERR_INTERNAL` | 500 |
| `ERR_LEDGER_INVARIANT` | 500 |
| `ERR_EMAIL_SEND` | 502 |
