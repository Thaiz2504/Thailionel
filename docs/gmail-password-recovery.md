# Quên mật khẩu bằng mã email qua Gmail

Đã bổ sung cho chế độ Neon: email tài khoản → nhận mã 6 số → nhập mã và mật khẩu mới → đăng nhập lại. Giữ nguyên đăng ký không cần xác nhận email (`AUTH_REQUIRE_EMAIL_VERIFICATION=0`), dữ liệu cũ và hiệu ứng đèn mật khẩu.

## Bật gửi email thật

1. Chọn Gmail dùng để gửi thư cho website. Bật **Xác minh 2 bước** cho tài khoản này.
2. Mở [Mật khẩu ứng dụng Google](https://myaccount.google.com/apppasswords), tạo mục tên **Chốt Kèo**, sao chép mật khẩu ứng dụng 16 ký tự. Không dùng mật khẩu Gmail thông thường.
3. Trong `.env.local`, điền ba dòng đã được chuẩn bị:

```dotenv
AUTH_EMAIL_PROVIDER=gmail
GMAIL_USER=email-gui-thu@gmail.com
GMAIL_APP_PASSWORD=mat_khau_ung_dung_16_ky_tu
```

Không gửi mật khẩu ứng dụng qua chat, không đưa vào biến `NEXT_PUBLIC_*` hay commit lên Git. Địa chỉ nhận là email đăng ký của người dùng, không bị giới hạn vào email gửi. Khoảng trắng trong mật khẩu ứng dụng khi sao chép được loại bỏ tự động.

4. Chạy `npm run email:check` để kiểm tra kết nối/xác thực SMTP. Lệnh không gửi thư và không in thông tin bí mật.
5. Khởi động lại website để nạp cấu hình. Nếu chỉ đổi thông tin Gmail trên bản đã build, dừng server rồi chạy `npm run start -- -H 127.0.0.1 -p 3000`; không cần build lại. Nếu dùng `npm run dev`, dừng và chạy lại lệnh đó.
6. Mở `/login?mode=forgot`, nhập email tài khoản cũ, lấy mã trong hộp thư hoặc thư rác, đặt mật khẩu mới. Mã không xuất hiện trong URL, API trả về, log hoặc bộ nhớ lưu trữ trình duyệt.

Google có thể không cung cấp Mật khẩu ứng dụng cho tài khoản bị quản lý hoặc bật Bảo vệ nâng cao. Xem [hướng dẫn chính thức](https://support.google.com/accounts/answer/185833?hl=vi). Gmail SMTP dùng TLS qua cổng 465 theo [hướng dẫn Nodemailer](https://nodemailer.com/smtp). Không tắt kiểm tra chứng chỉ TLS.

## Bảo vệ và cách hoạt động

- Mã tạo bởi Better Auth, lưu dạng băm trong bảng xác thực hiện có; không cần thay đổi schema hoặc chuyển lại dữ liệu.
- Có hiệu lực 10 phút, dùng một lần; mã sai 3 lần sẽ mất hiệu lực. Gửi lại dùng mã mới; giao diện chờ 60 giây, máy chủ giới hạn thêm theo email/IP.
- Email chưa đăng ký nhận cùng thông báo chung, không gửi mã và không tự tạo tài khoản.
- Đặt mật khẩu mới thu hồi phiên đăng nhập cũ. Mã và mật khẩu chỉ ở trạng thái tạm của biểu mẫu, được xóa sau thành công; không lưu localStorage/sessionStorage.
- Luồng khôi phục bằng liên kết cũ vẫn được giữ cho các email đã phát trước đó và chế độ Supabase.
- Gửi thư lỗi trả thông báo thử lại; thông tin SMTP và mật khẩu không được trả về trình duyệt.

## Kiểm tra

`npm run typecheck`, `npm run test:unit`, `npm run build`, `npm run test:browser`. Ca xác thực dùng PostgreSQL PGlite cô lập; Chrome dùng API fixture. Có kiểm tra mã sai, hết hạn, dùng lại, quá số lần thử, email chưa đăng ký, thu hồi phiên, giới hạn gửi, CSRF và không rò bí mật vào log. Giao diện kiểm tra mã bắt đầu bằng 0, xác nhận mật khẩu, gửi trùng, thông báo thành công, đăng nhập bằng mật khẩu mới và kích thước điện thoại.

**Trạng thái cấu hình khi triển khai:** chưa có `GMAIL_USER`/`GMAIL_APP_PASSWORD`, nên chưa gửi email thật. Điền cấu hình riêng rồi kiểm tra SMTP; các bài kiểm tra bằng fixture không chứng minh thư đã vào hộp thư Gmail thật.

Kết quả lượt triển khai 13/12/2026: build/TypeScript đạt; 120 ca unit đạt, bao gồm xác thực với PostgreSQL PGlite. Chrome đạt luồng đặt lại bằng mã, đăng nhập bằng mật khẩu mới, kiểm tra điện thoại và 8 nhóm chức năng hiện có. `email:check` báo thiếu cấu hình; không gửi thư thật, không đổi mật khẩu tài khoản thật và không tạo tài khoản thử trên Neon production.
