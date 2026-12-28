# Đèn mật khẩu và bố cục — 13/12/2026

Đã xem toàn bộ video tham chiếu `snapsave.vn_facebook_6b1402ef70997.mp4` (13,74 giây). Khoảng giây 5–6 và 11, chùm sáng đi ngang qua ô làm lộ chữ; khi con trỏ ở phía trên/dưới hoặc quá gần đèn, mật khẩu vẫn bị che. Đây là cơ chế được triển khai lại.

## Hành vi

Đợt sửa theo phản hồi: bỏ nền vàng đặc khi soi, dùng quầng sáng có viền mềm như video. Chỉ biểu tượng SVG xoay quanh đầu đèn; nút chạm và vòng focus đứng yên. Chùm sáng xuất phát từ đầu đèn, có quầng ngắn ngay khi bật, không phải chờ con trỏ di chuyển. Lớp chữ rõ nằm bên trong đường viền input, giữ nguyên đường viền khi soi. Tọa độ được đo khi khởi tạo/thay đổi kích thước, không đọc lại layout trong mỗi lần cập nhật tween.

- Desktop dùng chuột: bật đèn rồi di chuyển con trỏ. Góc và chiều dài chùm sáng theo con trỏ; chữ chỉ hiện ở phần giao nhau với chùm sáng. Input thật vẫn là `password`, lớp chữ rõ có `aria-hidden` và không nhận thao tác.
- Cảm ứng, kể cả máy tính lai: chạm để xem/ẩn trực tiếp. Bàn phím và chế độ giảm chuyển động cũng dùng cách này.
- Rời cửa sổ, cuộn hoặc thay đổi kích thước sẽ che vùng soi. Tắt đèn loại bỏ lớp chữ rõ; ẩn tab hoặc gửi biểu mẫu tự che mật khẩu.
- GSAP dùng hai `quickTo` 120ms, cùng một phép tính cho góc đèn và vùng cắt chữ. Pointermove gom một lần mỗi frame; listener, observer, tween và style được dọn khi tắt/unmount.
- Biến vị trí dùng tên `reach`, tránh thuộc tính `length` khiến GSAP coi đối tượng là một mảng.

## Bố cục

Khung chung từ 80rem lên 88rem. Khung xác thực từ 960px lên tối đa 1280px, ảnh biển dùng tài nguyên hiện có, chữ và lớp phủ giữ tương phản. Dưới 992px, bỏ cột ảnh và chuyển thành một cột. Điện thoại có lề an toàn, ô nhập 52px, nút đèn 44px và chữ nhập 16px.

Phối hợp Taste cho tỷ lệ/ảnh/căn lề, Emil cho phản hồi và thao tác cảm ứng/bàn phím, GSAP cho chuyển động có cleanup. Không thêm thư viện chuyển động mới.

## Xác minh

Build/TypeScript đạt. Kiểm thử Chrome với API fixture kiểm tra rọi ngang, lên/xuống, chùm ngắn, che khi mất focus, bật lại, tắt đèn, cảm ứng, giảm chuyển động và tự che khi gửi. Kiểm tra không tràn ngang, căn giữa và bề rộng biểu mẫu tại 320/390/768/1024/1440/1920px. Bộ luồng khám phá và 8 nhóm chức năng hiện có chạy cùng bộ kiểm thử.

Ảnh kiểm tra được tạo trong `.next/browser-artifacts`: `auth-lamp-desktop.png`, `auth-lamp-away-desktop.png`, `auth-responsive-390.png`, `auth-responsive-1920.png`, `auth-register-mobile.png`.

Giới hạn: kiểm tra trên Chrome giả lập kích thước/cảm ứng, chưa kiểm tra điện thoại thật hoặc bàn phím mềm. Đây là đợt sửa xác thực và kích thước container; chưa chạy lại toàn bộ checker Taste, không coi báo cáo Taste cũ là kết quả mới. Kiểm thử dùng dữ liệu fixture, không ghi tài khoản/chuyến đi thử vào Neon thật.
