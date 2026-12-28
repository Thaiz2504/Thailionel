# Phối hợp Taste, Emil và GSAP

`GATE: OPEN 42 (rounds used up)` — kết quả kiểm tra cuối, không phải PASS toàn bộ Taste.

Ngày kiểm tra: 11/12/2026. Phạm vi: chỉnh ứng dụng Chốt Kèo hiện có, giữ chức năng, màu biển và đèn mật khẩu.

## Các thay đổi đã áp dụng

| Trước | Sau | Lý do |
| --- | --- | --- |
| Tiêu đề mở đầu chỉ gợi cảm xúc, có các vòng tròn chữ giống avatar. | Nói rõ lên lịch du lịch cùng hội bạn; dùng biểu tượng nhóm và mô tả link mời. | Người mới hiểu sản phẩm làm gì; không gợi bằng chứng khách hàng không có. |
| Nhiều nhãn 8–12px, ô chọn 13–15px. | Tăng nhãn/ghi chú, nội dung thẻ 16px và ô nhập cảm ứng tối thiểu 16px. | Dễ đọc và tránh trình duyệt iOS phóng to khi focus. |
| Viewport chưa bật vùng an toàn. | `viewportFit: cover`, `interactiveWidget: resizes-content`, padding theo safe area. | Nội dung và nút nổi có cơ sở xử lý vùng khuyết và bàn phím mềm. |
| Flip 420ms; bàn phím cũng chạy chuyển động lọc/cuộn. | Flip 240ms, nhẹ hơn trên cảm ứng; bàn phím cập nhật ngay. | Thao tác thường xuyên không phải đợi animation trang trí. |
| CSS và GSAP đều có animation mở đầu hero. | Bỏ keyframe CSS mở đầu trùng; GSAP giữ quyền điều khiển hero. | Một bộ điều khiển cho mỗi chuyển động. |
| Đóng phim làm cleanup tween mở trước. | Tween đóng ghi đè từ giá trị hiện tại và dùng ease-out. | Tránh tua về trạng thái ban đầu khi đóng trong lúc mở. |
| Thiếu phản hồi nhấn chung. | Nút nhấn nhẹ 120ms; focus xuất hiện ngay; giảm chuyển động bỏ dịch chuyển. | Thấy phản hồi ngay mà không ảnh hưởng bố cục. |
| Ảnh câu chuyện xếp nghiêng với tem và chữ trang trí. | Cặp ảnh thẳng hàng, bỏ tem/chữ phụ. | Tập trung vào ảnh, ít chi tiết lấn ra ngoài khung. |

## Những gián đoạn đã thử

| Vị trí | Gián đoạn | Kết quả |
| --- | --- | --- |
| Cuộn bằng GSAP | Cuộn tay và tắt hiệu ứng giữa chừng. | Dừng tại chỗ, khôi phục kiểu cuộn, không giành focus. |
| Danh sách ý tưởng | Đổi tìm kiếm/sắp xếp liên tiếp; thao tác bàn phím. | Không để thẻ chồng nhau; bàn phím không chạy Flip. |
| Hộp phim | Escape; đóng nhanh; đổi reduced motion khi đang đóng. | Đóng được, dừng video, trả focus và phục hồi cuộn. |
| Vé gợi ý | Bấm liên tiếp và tắt chuyển động. | Giữ kết quả cuối, không để nội dung trong suốt. |
| Tab phòng kèo | Chuyển nhanh, đổi kích thước và reduced motion. | Chỉ báo căn đúng, vẫn có dấu tab khi tắt chuyển động. |

## Xác minh và giới hạn

- Build production và TypeScript: đạt.
- `npm run test:browser`: đạt khám phá du lịch và 8 nhóm chức năng trên Chrome với API fixture, gồm kiểm tra mới cho bàn phím, viewport, cỡ chữ cảm ứng và nút video 44px.
- Ảnh giao diện nằm trong `.next/browser-artifacts`; ảnh Taste trước sửa tại `.taste-skill/shots/before-desktop.png`.
- Báo cáo Taste gốc: `.taste-skill/before-gate.log`; lượt sau sửa: `.taste-skill/after-gate.log`. Trước sửa công cụ báo 67 FAIL. Các quy ước starter như `.wrap`, mỗi section đúng một/hai màn hình, dealt moment và bộ CSS riêng chưa áp lên ứng dụng này; không coi kết quả chức năng đạt là toàn bộ Taste đạt.
- Ba lượt Taste: **67 → 55 → 42 FAIL**, lượt cuối còn **37 WARN**, không dùng waiver. Báo cáo đầy đủ từng finding và vị trí: `.taste-skill/final-gate.log`; trạng thái công cụ: `.taste-skill/gate.json`.
- Các nhóm còn mở: `button-styles`; `copy-fact`, `copy-headings`, `copy-actions`; `heading-scale`; `contrast` ở nhãn trên ảnh phim; `photo-upscale` ở ảnh hero và ảnh câu chuyện trên mobile; các quy ước `motion-layer`, `moment-none`, `hero-screen`, `section-height`, `one-section`, `one-heading`, `container-edges`, `row-lines`, `split-pair`, `nav`, `nav-covers`, `off-grid`, `container`. Không coi tất cả là cảnh báo sai: ảnh crop dọc vẫn cần nguồn độ phân giải cao hơn và một số chi tiết thị giác còn có thể cải thiện.
- Lượt cuối không còn các finding `focus-ring`, `focus-visible`, `focus-hidden` đã xuất hiện ở lượt hai. Chế độ bàn phím dùng cuộn ngay và scroll padding tránh header che nội dung.
- Áp dụng giới hạn ba lượt theo `.agents/skills/design-taste-frontend/references/gate.md`: “At the last round the gate says once \"rounds used up\": stop fixing, put the open FAILs in the report, finish.” Đây là giới hạn của công cụ đánh giá, không phải yêu cầu duyệt hoặc bằng chứng giao diện đã hoàn hảo.
- Không sửa công cụ, không thêm waiver để che kết quả. Quyết định giữ kiến trúc có API, danh sách, bộ lọc và bảng so sánh được giải thích trong `DESIGN.md`.
- Chưa xác minh Safari iPhone/Android trên máy thật, cảm giác chạm, bàn phím mềm hoặc hiệu năng trên điện thoại cũ. Chưa chạy xác thực với Supabase thật trong đợt này.

Các bộ skill mới tự được nhận diện từ lượt trò chuyện tiếp theo; trong đợt này đã đọc trực tiếp hướng dẫn để áp dụng vào mã nguồn.

## Đợt tiếp tục: tải trang và tương tác

Phạm vi đợt này: sửa nguyên nhân tải video ngoài ý muốn, cập nhật thanh tiến trình trực tiếp, thống nhất các nút chính và chỉnh crop ảnh điện thoại. Giữ báo cáo ba lượt phía trên; đợt này dùng một lượt đối chiếu Taste sau thay đổi, không đặt mục tiêu thay toàn bộ ứng dụng bằng starter.

Kết quả đo trước đợt này (`.taste-skill/perf.log`, ba lần tải mỗi kích thước): desktop tải **4473,7 KiB**, trong đó video **3776,6 KiB**; mobile **663,9 KiB**. CLS trung vị **0,000** ở cả hai. Công cụ còn báo ảnh thiếu thuộc tính width/height: ứng dụng dùng Next Image `fill` trong khung có kích thước CSS; đây vẫn là FAIL của công cụ, không phải đã kiểm tra đạt, dù phép đo không ghi nhận dịch chuyển bố cục.

Thay đổi: video nền phát theo yêu cầu, giữ ảnh biển khi chưa phát; thanh tiến trình cuộn ghi transform trực tiếp và chỉ cập nhật trạng thái nút về đầu khi cần; nút chính dùng một bán kính/cỡ chữ; nhãn trên ảnh phim có nền tương phản; ảnh nền mobile giới hạn phần trên để tránh kéo crop dọc qua cả biểu mẫu.

### Kết quả đo lại

| Chỉ số | Trước | Sau |
| --- | --- | --- |
| Tổng tải desktop 1440px | 4473,7 KiB | 697,1 KiB (giảm khoảng 84,4%) |
| Tổng tải mobile 390px | 663,9 KiB | 663,9 KiB |
| CLS trung vị desktop/mobile | 0,000 / 0,000 | 0,000 / 0,000 |
| LCP trung vị desktop/mobile | 560 / 444ms | 540 / 412ms |

Nguồn: `.taste-skill/perf-after.log` và `.taste-skill/perf-after.json`, ba lần tải mỗi kích thước trên Chrome cục bộ. Đây là số đo phòng thử trên cùng máy, không phải dữ liệu người dùng thật hay kết luận FPS trên điện thoại. Khi bấm phát, trình duyệt vẫn tải video theo yêu cầu.

Kiểm tra hiệu năng còn **2 FAIL, 4 WARN**: thiếu thuộc tính width/height ở các Next Image `fill` (mỗi kích thước một FAIL); JavaScript đã parse khoảng 665,7 KiB và một số ảnh lớn hơn khung hiển thị. Không bỏ cảnh báo khỏi công cụ. Các chỉ số tải tổng, yêu cầu hỏng, long task, blocking time và CLS đều được công cụ đánh giá PASS trong lần chạy này.

Build và kiểm thử Chrome đều đạt lại sau thay đổi. Ca mới xác nhận không có yêu cầu video khi mở trang, bấm phát mới tải, dừng phát hoạt động; thanh tiến trình cập nhật đúng và không ghi biến `--scroll-progress` lên root.

Đối chiếu Taste đợt này: **`GATE: OPEN 42 (rounds used up)`**, **38 WARN**, không waiver; từng finding trong `.taste-skill/followup-gate.log`. Không còn finding `photo-upscale` ở lượt này. Tổng số FAIL không giảm thêm vì bộ kiểm tra ghi thêm `nav-covers` cho nút về đầu, `spill` cho bố cục hero trên mobile và `tap-size` cho liên kết logo ở 320px.

Các nhóm còn mở ở lượt mới: `button-styles`, `copy-fact`, `copy-headings`, `copy-actions`, `heading-scale`, `contrast` (dòng chữ ở ảnh phim), `motion-layer`, `moment-none`, `hero-screen`, `section-height`, `one-section`, `one-heading`, `container-edges`, `row-lines`, `split-pair`, `nav`, `nav-covers`, `spill`, `off-grid`, `tap-size`, `container`. Các kiểm tra về starter và phân tích khung ảnh không tương đương với kiểm thử chức năng đã đạt; các cảnh báo về tương phản, vùng chạm và khả năng che nội dung vẫn là việc cần xem xét tiếp, không phải được miễn trừ.
