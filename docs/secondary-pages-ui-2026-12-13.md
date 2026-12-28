# Quản lý, dữ liệu cá nhân và trạng thái — 13/12/2026

Phạm vi: phần quản lý kèo, dữ liệu cá nhân, hoàn tất ẩn danh/xóa tài khoản, trang không tìm thấy và error boundary. Giữ phong cách biển, đèn mật khẩu, API nghiệp vụ và cấu hình Gmail đang tạm hoãn.

## Thay đổi

- StatusCard dùng chung ảnh biển, tiêu đề dễ đọc và hành động rõ cho 404, lỗi tải nội dung và hoàn tất xử lý dữ liệu.
- Trang 404 có lối về trang chủ/Kèo của tôi, giữ trạng thái HTTP 404 và noindex. Error boundary không hiển thị chi tiết lỗi nội bộ, có nút thử tải lại bằng retry theo tài liệu Next.js 16.5 đang cài.
- Quản lý kèo tách đổi tên/gia hạn khỏi thay đổi trạng thái. Mở xác nhận đưa focus đến nội dung; quay lại tìm đúng nút mới được dựng lại trong DOM, không giữ tham chiếu nút đã tháo.
- Dữ liệu cá nhân xếp nhãn/giá trị một cột trên điện thoại. Xác nhận xóa có phần giải thích tác động, ô XOA được liên kết với mô tả cho trình đọc màn hình, nút vẫn khóa khi chưa đủ xác nhận.
- Quay lại không gửi yêu cầu xóa và trả focus về nút mở. Cảnh báo số dư/khoản chờ và các bước xác nhận cũ được giữ nguyên. Hoàn tất đưa focus tới tiêu đề.
- Dùng lớp GSAP AppMotion/Notice hiện có; không thêm hiệu ứng làm trì hoãn thao tác nhạy cảm hoặc thay đổi điều kiện thực hiện.

## Kiểm tra và giới hạn

Build/TypeScript đạt. Chrome dùng API fixture tạo phản hồi tổng quan lỗi có chủ đích để kiểm tra error boundary và nút thử lại thực sự nạp lại nội dung. Kiểm tra mở/quay lại không tự đóng/xóa, focus, chặn xóa khi chưa nhập XOA, mô tả hỗ trợ đọc màn hình, hoàn tất ẩn danh/xóa, HTTP 404/noindex và không tràn ngang tại 320/390/768/1024/1440/1920px, cùng 8 nhóm luồng hiện có.

Ảnh `.next/browser-artifacts/privacy-mobile.png`, `not-found-390.png`, `not-found-1440.png`. Tất cả thao tác xóa/đóng/hủy trong kiểm thử chỉ dùng fixture, không thay đổi dữ liệu thật trên Neon production.

Chưa kiểm tra điện thoại hoặc trình đọc màn hình thật; kiểm tra aria/focus là kiểm tra DOM trên Chrome. Chưa chạy lại toàn bộ checker Taste, không tuyên bố đạt mọi quy tắc starter Taste.
