# Chuyển sang Neon Free — 13/12/2026

## Kết quả

Đã chuyển cơ sở dữ liệu và cấu hình ứng dụng cục bộ từ Supabase sang Neon Free. Nguồn Supabase `khpqjarufadscnmavuxc` được khôi phục, đọc để sao lưu và giữ nguyên dữ liệu. Không xóa dự án nguồn.

- Organization: SGU, xác nhận gói Free.
- Neon project: `hidden-dream-76493967` (Chot Keo), Singapore, PostgreSQL 17; compute 0,25 CU, scale-to-zero theo mặc định gói Free.
- Nhánh ứng dụng: `br-quiet-poetry-biq8negw` (production).
- Nhánh kiểm thử: `br-mute-pine-bi2784ck` (migration-validation). Chỉ nhánh này chứa dữ liệu giả phục vụ kiểm thử.
- Trước chuyển: 15 bảng public, 1 tài khoản, chưa có chuyến đi/thành viên/khoản chi/thanh toán; rate_limits có 2 dòng. Không có tệp Storage, OAuth hoặc MFA đang dùng.

## Bảo toàn và kiểm chứng

Đã lưu public.dump và source-auth.dump trong `.private-backups/2026-12-13T02-10-56.282Z/`; verified.json ghi đối chiếu thành công. Không chia sẻ các file này vì có dữ liệu riêng tư và hash mật khẩu. Cấu hình cũ giữ tại `.private-backups/before-neon/`.

Đối chiếu chỉ đọc riêng bằng scripts/neon-verify-migration.ts đã xác nhận cả 15 bảng có cùng số dòng/checksum; UUID, email, hash mật khẩu, metadata và trạng thái xác nhận của tài khoản đều được giữ. Không biết hoặc ghi lại mật khẩu dạng rõ của chủ tài khoản. Khóa INVITE_SECRET giữ nguyên; Better Auth dùng khóa mới riêng. Người tổ chức cần đăng nhập lại vì phiên Supabase cũ không chuyển sang nhà cung cấp mới.

Lượt đầu khôi phục public xong nhưng bước tiếp theo thất bại và rollback auth. Lượt --resume-public kiểm tra đúng danh sách bảng/checksum trước khi tiếp tục; không ghi đè public, nhập auth và đối chiếu nguồn mới thành công. Các bản backup trước đó vẫn được giữ.

Sau cutover, ghi mới nằm trên Neon. Không chép lại Supabase cũ đè lên Neon hoặc đổi URL ngược mà chưa xử lý các ghi mới. Công cụ so sánh nguồn/đích dùng để kiểm chứng thời điểm chuyển, không phải yêu cầu hai bên tiếp tục giống nhau sau khi ứng dụng phát sinh dữ liệu mới.

## Đăng nhập hiện tại

Theo yêu cầu người dùng, `AUTH_REQUIRE_EMAIL_VERIFICATION=0`: đăng ký bằng email/mật khẩu tạo phiên dùng ngay, không gửi email xác nhận. Chưa cấu hình mail nên không hiện đăng nhập bằng mã/link và quên mật khẩu qua email; truy cập trực tiếp màn hình khôi phục báo chưa khả dụng. Đèn mật khẩu vẫn hoạt động ở đăng nhập/đăng ký.

Khi bổ sung email sau này: cấu hình AUTH_EMAIL_API_KEY/AUTH_EMAIL_FROM, kiểm tra gửi thư thật, rồi đặt AUTH_REQUIRE_EMAIL_VERIFICATION=1 nếu muốn bắt xác nhận. Màn hình lấy phương thức từ API capabilities, không cần sửa nút thủ công. Không đưa khóa bí mật vào biến NEXT_PUBLIC hoặc Git.

## Kiểm tra

- Build/TypeScript đạt; 117 kiểm thử đạt, gồm bcrypt cũ, OTP/link một lần, reset, CSRF, RLS và chế độ không email.
- 126 kiểm thử tích hợp nghiệp vụ đạt trên Neon thật, nhánh kiểm thử riêng.
- Đăng ký/OTP/mật khẩu/phiên/đăng xuất và đăng ký không email trên Neon thật đạt với tài khoản giả, email thu trong bộ nhớ.
- Chrome đạt khám phá và 8 nhóm luồng; có kiểm tra ẩn phương thức email, màn hình khôi phục không để form hỏng, đăng ký dùng ngay, GSAP và đèn mật khẩu.
- Kết nối pooled Neon cục bộ đạt; API health 200, capabilities báo ba chức năng email tắt, danh sách kèo chưa đăng nhập trả 401 đúng quyền.
- Ứng dụng chạy cục bộ tại http://127.0.0.1:3000. Chưa thay cấu hình tại một dịch vụ hosting bên ngoài, chưa gửi email thật hoặc đăng nhập thay chủ tài khoản.

Giao diện biển đã căn lại phần ảnh cuối trang; báo cáo Taste gần nhất vẫn còn 38 FAIL / 32 WARN, xem [đối chiếu giao diện](neon-layout-audit.md). Không gọi đây là đạt toàn bộ Taste.
