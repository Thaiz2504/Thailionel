# Sửa cảnh báo Taste và giao diện điện thoại

Đối chiếu mới nhất sau căn cột cuối trang: [giao diện sau bổ sung Neon](neon-layout-audit.md), **38 FAIL / 32 WARN**. Giao diện giữ biển, GSAP và đèn mật khẩu. Phần chuyển dữ liệu cloud chưa hoàn tất; xem [trạng thái Neon](neon-migration.md).

Đợt mới nhất: [bộ lọc, chữ và ảnh biển](coastal-controls-audit.md), **40 FAIL / 32 WARN**. Build và Chrome đạt trên mã được giữ lại; phần căn cột kết trang vẫn mở và đã được ghi rõ trong báo cáo.

## Đợt thống nhất lề và nút — 12/12/2026

Đã thống nhất khung đọc 80rem, lề nội dung 24px/18px, khoảng đệm section 80px/48px; bỏ đường phân cách ở lối tắt và dải bốn bước. Các nút phụ dùng cùng nền xanh nhạt, viền và góc 12px; nút trong phần câu chuyện dùng cùng kích thước với nút chính. Nút trên ảnh giữ navy để bảo đảm tương phản. Phần kết trang thành dải navy đầy chiều rộng với nội dung cùng lề thay vì thêm một lớp đệm lệch khỏi phần khám phá.

Build production và Chrome đạt khám phá cùng 8 nhóm luồng với API fixture; ảnh 320/360/390/768px không tràn ngang, điều hướng đủ vùng chạm. Các ca GSAP ngắt/giảm chuyển động và đèn mật khẩu vẫn đạt. Đây là giả lập Chrome, chưa xác minh trên thiết bị thật hoặc Supabase thật.

Báo cáo cuối: [Đối chiếu giao diện biển](coastal-system-audit.md). Taste giảm **56 FAIL / 41 WARN → 47 FAIL / 36 WARN**. Kiểu nút giảm 9 → 4 FAIL; khoảng cách section còn WARN nhưng không còn FAIL. Hero-fill, flush, tương phản, vùng chạm, tràn ngang và focus đạt. Lượt 320×640px còn WARN chỉ dẫn cuộn cuối hero chưa nằm trọn màn hình đầu.

Dữ liệu cuối ở `.taste-skill/coastal-final/report.json` và `.taste-skill/coastal-final-check.log`; lượt trung gian ở `.taste-skill/coastal-system/`. Lịch sử các đợt trước giữ nguyên bên dưới; không coi kiểm tra chức năng đạt là toàn bộ Taste đã đạt.

Phạm vi: khắc phục các cảnh báo còn lại sau đợt tối ưu tải trang; giữ màu biển, GSAP và đèn mật khẩu.

## Thay đổi

| Vấn đề | Cách xử lý | Kiểm tra |
| --- | --- | --- |
| Nút nổi che chữ khi cuộn. | Đưa nút hiệu ứng/về đầu vào thanh công cụ có nền đặc, dành khoảng trống ở cuối trang; ẩn khi nhập liệu hoặc mở phim. | Thanh rộng bằng viewport, có nền trắng, body chừa đủ chiều cao. |
| Logo thiếu vùng chạm và sát nút bên cạnh ở 320px. | Logo tối thiểu 44px, điều chỉnh khoảng cách và cỡ chữ thanh đầu trang trên màn hình hẹp. | 320, 360, 390, 768px: các nút đủ cao, nằm trong màn hình và không chồng nhau. |
| Biểu mẫu làm ảnh hero kéo dài trên điện thoại. | Tách tìm ý tưởng thành phần riêng có tiêu đề, nhãn và nút gửi; hero chỉ giữ giới thiệu và hành động chính. | Form có ngoài khung ảnh, tìm/lọc vẫn hoạt động; không tràn ngang. |
| Chữ trên ảnh phim thiếu tương phản. | Caption đặt trên nền navy đặc; tăng cỡ chữ điều khiển phim. | Kiểm tra mã màu, ảnh chụp và đối chiếu Taste. |
| Tiêu đề rời rạc và nhiều cấp không rõ. | Dùng tiêu đề gọi tên nội dung, thống nhất cỡ h2; bỏ h2 trang trí khỏi footer. | Tiêu đề thực thuộc từng phần nội dung, giữ các h3 ở cấp nhỏ hơn. |
| Khung template bị hiểu thành cả một section/hero dài. | Trang chủ tự sở hữu một main, các section trực tiếp bên trong; các trang ứng dụng dùng main của PageContent. | Trang chủ/đăng ký có đúng một main, không main lồng nhau; đích skip link vẫn là #main-content. |

## Xác minh

- Build production và TypeScript: đạt.
- Chrome với API fixture: đạt khám phá và 8 nhóm chức năng; có kiểm tra bổ sung 320–768px và đèn mật khẩu ở 320px.
- Không khóa pinch zoom, không giảm cỡ chữ ô nhập dưới 16px và không thay cơ chế bật/tắt mật khẩu.
- Ảnh chụp sau sửa: `.next/browser-artifacts/mobile-audit-320.png`, `mobile-audit-360.png`, `mobile-audit-390.png`, `mobile-audit-768.png`.
- Báo cáo trước sửa: `.taste-skill/followup-gate.log` (42 FAIL). Báo cáo đợt này: `.taste-skill/mobile-round-1.log` và lượt đối chiếu sau nếu có.

Lượt đầu sau sửa không còn các nhóm finding `tap-size`, `nav-covers`, `contrast`, `spill`, `focus-*` và `heading-scale`. Tổng số vẫn là 43 FAIL vì việc sửa cấu trúc main khiến công cụ nhận diện và kiểm tra riêng các section thay vì coi cả trang là một hero dài. Các phát hiện mới gồm nhịp khoảng cách, section cao theo số màn hình, thiếu ảnh ở phần chỉ có chữ/biểu tượng và quy ước starter.

Đã xử lý tiếp từ lượt đầu: rút gọn nút gửi thành “Tìm ý tưởng” để giữ chiều cao 48px; hero desktop kết thúc ở cuối màn hình; lề nội dung mobile thống nhất 18px; đưa lối tắt vào khu khám phá; trạng thái gợi ý chưa chọn có ảnh thật cùng hướng dẫn; rút gọn lời kêu gọi tạo kèo và sửa khoảng cách phía trên biểu mẫu. Build và kiểm thử Chrome đạt lại sau các thay đổi này.

Các kết quả Chrome là giả lập, chưa xác nhận cảm giác chạm, bàn phím mềm hay vùng khuyết trên điện thoại thật. API fixture không thay thế kiểm tra đăng nhập với Supabase thật.

## Sửa bổ sung sau đối chiếu

Lượt hai phát hiện dòng chỉ dẫn ở chân hero desktop đi xuống vùng thanh công cụ. Đã đưa dòng này lên trên thanh, đặt nền navy riêng cho chữ; ảnh/video nằm trong khung cắt cố định, chỉ phần ảnh bên trong chạy parallax. Ảnh nền hero là trang trí nên dùng alt rỗng và aria-hidden; các ảnh điểm đến, gợi ý và phim vẫn có mô tả.

Kiểm thử bổ sung xác nhận `hero.scrollHeight <= hero.clientHeight + 1` và dòng chỉ dẫn nằm hoàn toàn trên thanh công cụ. Có một lỗi cleanup GSAP được kiểm thử phát hiện: scale tách riêng còn sót khi tắt hiệu ứng. Đã đưa scale và y vào cùng tween để phục hồi đầy đủ; bản build và toàn bộ 8 nhóm kiểm thử Chrome đã đạt lại sau sửa.

Lịch sử Taste giữ nguyên, không xóa cảnh báo và không waiver: lượt hai báo `GATE: OPEN 46`. Sau khi gate kết thúc, lượt xác minh trực tiếp bằng consistency được lưu tại `.taste-skill/mobile-final-check.log` và `.taste-skill/mobile-final/report.json`; không coi gate cũ là bằng chứng cho mã đã sửa tiếp.

Kết quả lượt consistency đó: **56 FAIL, 41 WARN** (tổng finding theo hai kích thước, khác cách gộp của gate). Các check `hero-fill`, `hero-screen`, `contrast`, `text-contrast`, `nav-covers`, `spill`, `off-viewport`, `tap-size`, `heading-scale`, `focus-ring`, `focus-visible`, `focus-hidden`, `collide` đều PASS. Kiểm tra màn hình đầu tại 1280/1152/1024/896/768 không có FAIL/WARN; lượt đi qua trang ở 320px không có FAIL tràn màn hình. Các lỗi còn mở thuộc bố cục theo số màn hình, yêu cầu tỷ lệ hình ảnh, quy ước `.wrap`/motion kit, copy và kiểu nút. Đây chưa phải PASS toàn bộ Taste.
