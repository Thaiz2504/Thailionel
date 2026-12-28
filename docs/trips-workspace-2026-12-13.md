# Nâng cấp Kèo của tôi — 13/12/2026

Phạm vi: trang `/trips`, bộ sắp xếp và chuyển động danh sách. Giữ nguyên phong cách biển, đèn mật khẩu, dữ liệu Neon và cấu hình Gmail đang chờ người dùng bổ sung.

## Thay đổi

- Tổng quan 3 chỉ số từ danh sách thật: tổng số kèo, đang lên kế hoạch (lấy lịch/bình chọn), đã chốt.
- Bốn lựa chọn sắp xếp: thứ tự gốc, ngày bắt đầu tăng/giảm, tên tiếng Việt có sắp xếp số tự nhiên. Không sửa mảng dữ liệu nguồn; các mục bằng nhau giữ thứ tự.
- Trạng thái chưa có kèo dùng ảnh biển sẵn có, lời hướng dẫn và nút tạo đầu tiên. Không có kết quả lọc có hành động bỏ bộ lọc.
- Nút tạo nhanh cuộn đến biểu mẫu và focus tên kèo; giữ ý tưởng/ngày/nội dung người dùng đã nhập. Cuộn sử dụng cơ chế ngắt, focus và giảm chuyển động hiện có.
- Desktop hai cột; dưới 992px một cột, dưới 512px bộ lọc xếp dọc. Ô nhập/chọn 16px, vùng nhấn ít nhất 44px.
- GSAP Flip 220ms khi lọc/sắp xếp bằng con trỏ, chuyển động nhẹ trên điện thoại. Không phát lại khi tải mới dữ liệu; gõ tìm kiếm, bàn phím và giảm chuyển động cập nhật ngay. Tween được scope/cleanup và không animate trùng trip-link trong AppMotion.

## Xác minh

Build/TypeScript và 121 ca unit đạt, gồm tìm tiếng Việt không dấu, sắp xếp qua năm mới, giữ thứ tự khi cùng ngày và không sửa dữ liệu nguồn. Chrome kiểm tra trạng thái trống/có dữ liệu, chỉ số thật, tìm/lọc/sắp xếp, focus nút tạo nhanh, giữ ý tưởng, giảm chuyển động và không tràn ngang tại 320/390/768/1024/1440/1920px; chạy cùng bộ khám phá và 8 nhóm chức năng hiện có.

Ảnh: `.next/browser-artifacts/trips-empty-mobile.png`, `trips-list-390.png`, `trips-list-1440.png`, `selected-idea-mobile.png`. Dữ liệu trong ảnh là fixture, không thêm chuyến đi hay tài khoản thử vào Neon production.

Chưa kiểm tra trên điện thoại thật hoặc chạy lại toàn bộ checker Taste; báo cáo Taste trước đó vẫn là lịch sử, không phải kết quả PASS cho đợt này. Gửi email thật vẫn chờ cấu hình Gmail theo lựa chọn tạm hoãn của người dùng.
