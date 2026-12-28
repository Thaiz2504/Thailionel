# Bộ lọc, chữ và ảnh biển — 12/12/2026

Lượt tiếp theo đã xử lý hai finding căn cột cuối trang, còn **38 FAIL / 32 WARN**: [đối chiếu mới](neon-layout-audit.md). Nội dung bên dưới giữ lịch sử lượt 40 FAIL.

GATE: OPEN. Gate lịch sử chưa đạt toàn bộ; lượt này đối chiếu độc lập bằng consistency, không sửa kit hoặc thêm waiver.

## Thay đổi

| Trước | Sau | Lý do |
| --- | --- | --- |
| Lối tắt lọc là link về section hiện tại. | Button với aria-pressed/aria-controls và cuộn tới kết quả. | Phản ánh đúng thao tác lọc; GSAP dùng chính sách ngắt, giảm chuyển động và cleanup hiện có. |
| Biểu mẫu không có phản hồi bên trong. | Thông báo số ý tưởng tìm được trong role=status sau gửi. | Người dùng đọc và nghe được kết quả của thao tác. |
| Chỉ dẫn cuộn là một hành động thêm ở hero. | Giữ chỉ dẫn dưới dạng chữ; điều hướng chính, tạo kèo và phim vẫn sẵn có. | Giảm số hành động cạnh tranh ở màn hình đầu. |
| Nút video có một màu nền riêng ở chế độ nhẹ. | Dùng nền xanh nhạt của hệ nút phụ ở mọi chế độ. | Tránh quy tắc motion ghi đè màu và gây thiếu tương phản. |
| Một số chú thích nội dung dưới 16px. | Đưa đoạn giới thiệu, chú thích tìm kiếm, phim, FAQ và ghi chú kết trang lên 16px. | Dễ đọc trên điện thoại, giữ zoom của trình duyệt. |
| FAQ dùng ký hiệu trang trí, kết trang dùng vé giả. | Dùng ảnh bờ biển/vịnh có sẵn với alt mô tả và khung aspect-ratio. | Hình ảnh gắn với chủ đề du lịch, không làm phát sinh lời hứa về điểm đến. |

Taste phụ trách thứ bậc, màu và hình ảnh; Emil phụ trách tốc độ phản hồi và ngữ nghĩa điều khiển; GSAP tiếp tục sở hữu cuộn/reveal. Không thêm thư viện chuyển động. FAQ giữ disclosure native, câu trả lời hiện ngay cả khi giảm chuyển động.

## Xác minh

- Build production và TypeScript đạt.
- Khám phá cùng 8 nhóm kiểm thử Chrome đạt sau bản sửa cuối, với API fixture.
- Ca mới kiểm tra trạng thái lọc biển, role=status cùng số kết quả, câu trả lời FAQ và tỷ lệ tương phản chữ/nền nút video ít nhất 4,5:1 ở 320/360/390/768px.
- Các ca GSAP ngắt, bàn phím, giảm chuyển động, so sánh và đèn mật khẩu tiếp tục đạt.
- Ảnh đầu trang: `.next/browser-artifacts/mobile-audit-320.png`, `mobile-audit-390.png`, `coastal-desktop.png`.
- Chưa kiểm tra cảm giác chạm, bàn phím mềm/Safari trên điện thoại thật hoặc xác thực Supabase thật.

Báo cáo Taste của bản này: `.taste-skill/coastal-controls/report.json`, log `.taste-skill/coastal-controls-check.log`. Lịch sử trước: [47 FAIL / 36 WARN](coastal-system-audit.md).

## Kết quả Taste và phần còn mở

Kết quả: **40 FAIL / 32 WARN**, giảm từ **47 FAIL / 36 WARN**. Các check button-styles, text-only, body-size, form-fields, links, contrast, text-contrast, tap-size, hero-fill, spill, off-viewport và focus-visible đạt. Sweep 1280/1152/1024/896/768 không có finding.

Các nhóm chưa đạt gồm no-visual, copy-headings, motion-layer, section-height/tile, one-section, container-edges, row-lines và split-pair; một số cảnh báo về copy, nhịp section, metadata và ảnh vẫn còn. Ở 320×640px, chỉ dẫn tĩnh cuối hero còn cảnh báo nằm cắt qua mép màn hình đầu; nút tạo kèo đạt fold-action. Chi tiết từng phát hiện được giữ trong report.json, không waiver hoặc sửa checker.

Ảnh phần kết tạo thêm ba finding split-pair trên desktop: cột chưa cùng mép trên, đường bắt đầu cột phải và quy ước cạnh container. Lượt chỉnh grid để xử lý tiếp chưa được build vì automatic approval review không thể hoàn tất do tài khoản chạm giới hạn sử dụng. Đã hoàn tác riêng lượt chỉnh grid chưa kiểm chứng, giữ mã đúng với bản build và Chrome đã đạt, cùng báo cáo 40 FAIL / 32 WARN. Đây là lỗi xét duyệt do giới hạn sử dụng, không phải kết luận hành động không an toàn; chưa chạy lại build bằng cách khác.
