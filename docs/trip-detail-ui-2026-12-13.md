# Giao diện chi tiết kèo — 13/12/2026

Phạm vi: tổng quan, lịch rảnh, phương án bình chọn/chốt, thành viên và trang chi phí tại `/trips/[tripId]`. Dữ liệu, quyền, tính tiền và đèn mật khẩu được giữ nguyên; không đổi cấu hình Gmail đang tạm hoãn.

## Những thay đổi chính

- Đầu trang có ảnh biển trang trí, tên, trạng thái, ngày và vai trò từ dữ liệu thật. Desktop chia ảnh/nội dung, điện thoại dùng dải ảnh nhỏ; tên dài được xuống dòng.
- Thanh Tổng quan/Chi phí tách khỏi khối dashboard ngắn và nằm trực tiếp trong trip-room. Thanh bám trên màn hình khi cuộn đến cuối biểu mẫu; mục được chọn có nền xanh và gạch chân.
- Lối tắt đến lịch của tôi, phương án/kế hoạch, thành viên và mời bạn chỉ xuất hiện theo dữ liệu/quyền hiện tại. Dùng liên kết thật; nhấn thông thường cuộn có thể ngắt rồi focus mục đích. Bàn phím/giảm chuyển động tới ngay, không chờ tween.
- Gạch chân GSAP chỉ chuyển động khi đổi tab ở cùng bề rộng. Resize hủy tween đang chạy và đặt lại vị trí, tránh gạch chân trượt từ tọa độ màn hình cũ.
- Dưới 992px, các cột tổng quan và chi phí xếp dọc. Điều khiển ít nhất 44px, ô nhập/chọn/textarea 16px. Số tiền ở dòng riêng trên màn hình nhỏ, thẻ phương án giữ checkbox native và tô nền khi được chọn.
- Trang chi phí có tiêu đề/hướng dẫn, thanh làm mới rõ ràng và trạng thái chưa có khoản chi. Khoảng cách khối nhắc việc, tiến trình và biểu mẫu được thống nhất.

## Xác minh và giới hạn

Build/TypeScript đạt. Chrome với API fixture kiểm tra tổng quan tên dài và chi phí tại 320/390/768/1024/1440/1920px, vùng chạm, cỡ chữ, thanh điều hướng bám khi cuộn sâu, focus không bị che, căn gạch chân khi đổi kích thước và đổi tab nhanh. Chạy cùng kiểm thử khám phá và 8 nhóm chức năng hiện có, bao gồm đèn mật khẩu, OTP, lịch rảnh, bình chọn, chốt kèo, chi phí và chuyển tiền.

Ảnh trong `.next/browser-artifacts`: `room-overview-390.png`, `room-overview-1440.png`, `room-costs-390.png`, `room-costs-1440.png`, `tasks-mobile.png`, `split-mobile.png`. Nội dung trong ảnh là dữ liệu fixture; không tạo tài khoản/kèo thử trên Neon production.

Chưa kiểm tra trên điện thoại thật hoặc chạy lại toàn bộ checker Taste. Báo cáo Taste trước đó là lịch sử; không coi các kiểm tra chức năng và ảnh ở đây là đạt toàn bộ quy tắc starter Taste.
