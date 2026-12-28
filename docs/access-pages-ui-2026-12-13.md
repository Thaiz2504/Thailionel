# Lời mời và khôi phục truy cập — 13/12/2026

Nâng cấp `/invite/[token]` và `/recover`, dùng chung bố cục JourneyAccess. Không đổi đăng ký/đăng nhập, đèn mật khẩu, dữ liệu Neon hoặc cấu hình Gmail đang tạm hoãn.

## Giao diện và thao tác

- Desktop hai cột ảnh biển/biểu mẫu, khung tối đa 76rem. Điện thoại một cột, ảnh cao 128px, cỡ chữ nhập 16px và nút chính 48px.
- Lời mời nêu tên kèo, khung ngày dự kiến, cách dùng tên trong nhóm và thông tin riêng tư trước khi tham gia. Không cần tạo tài khoản; phần đồng ý chia sẻ không chọn sẵn.
- Tên bị trùng giữ nguyên nội dung, đánh dấu ô chưa hợp lệ và đưa focus về ô tên. Lời mời không dùng được hoặc kèo ngừng nhận thành viên không hiện biểu mẫu tham gia.
- Khôi phục nêu rõ đây là hồ sơ thành viên trong kèo. Thiếu mã có hướng dẫn xin link; mã bị từ chối bỏ nút gửi lại, giữ thông báo và lối về trang chủ.
- Mã khôi phục vẫn được xóa khỏi URL khi đọc và chỉ gửi sau khi người dùng bấm Tiếp tục; không ghi mã lên giao diện hay tự tiêu thụ khi mở link. Giữ no-referrer/noindex.
- GSAP chỉ zoom ảnh nhẹ một lần trên desktop. Điện thoại, bàn phím và giảm chuyển động không chờ hiệu ứng; panel/form không chịu tween trùng với ảnh.

## Kiểm tra

Build/TypeScript đạt. Chrome dùng API fixture để kiểm tra lời mời bình thường, link đã đóng/không hợp lệ, tên trùng và focus, yêu cầu đồng ý trước tham gia, giữ tên khi resize, khôi phục thiếu/sai/hợp lệ và chống gửi trùng. Kiểm tra không tràn ngang tại 320/390/768/1024/1440/1920px, cùng bộ khám phá và 8 nhóm chức năng hiện có.

Ảnh: `.next/browser-artifacts/invite-entry-390.png`, `invite-entry-1440.png`, `recover-entry-390.png`, `recover-entry-1440.png`. Đây là dữ liệu fixture, không gửi lời mời hoặc sử dụng mã thật trên Neon production.

Chưa kiểm tra trên điện thoại thật, chưa chạy lại toàn bộ checker Taste; không tuyên bố đạt hết quy tắc starter hoặc mọi cảnh báo Taste. Đèn mật khẩu tiếp tục nằm trong bộ kiểm thử trình duyệt chung.
