# Hoàn thiện khả năng phục hồi — 27/12/2026

Phạm vi là các trang làm việc của Chốt Kèo: danh sách kèo, hồ sơ, phòng kèo và sổ chi phí. Giữ giao diện biển, Manrope, ảnh hiện có, GSAP và đèn mật khẩu. Không đổi nghiệp vụ hoặc cấu hình dịch vụ.

## Sáu skills được áp dụng

| Skill | Áp dụng trong đợt này |
| --- | --- |
| Design Taste | Giữ hệ màu, font và biểu tượng của dự án; bố cục thông báo co giãn, không thêm dữ liệu hoặc hình trang trí giả. |
| Emil Design Engineering | Đường phục hồi nằm cạnh lỗi; thao tác cập nhật không làm mất bản nhập hoặc thay toàn bộ biểu mẫu. |
| Impeccable | Hoàn thiện trạng thái tải, cập nhật, lỗi, thử lại và hết phiên; kiểm tra source và trải nghiệm trên trình duyệt. |
| Unslop | Một thành phần RefreshNotice dùng chung; thông báo và nút nói trực tiếp điều người dùng cần làm. |
| Mobile Native | Nút cập nhật tối thiểu 48px, xếp dọc trên màn hình nhỏ; giữ hệ viewport, safe area và pinch zoom hiện có. |
| Animation Performance | Trạng thái cập nhật dùng biểu tượng tĩnh và chữ; không thêm vòng lặp, animation kích thước, cập nhật React mỗi frame hoặc lớp GPU. |

## Thay đổi

- `useResource` tách dữ liệu theo đường dẫn và hủy yêu cầu cũ. Khi chuyển tài nguyên, lần render đầu không lộ dữ liệu của tài nguyên trước.
- Lỗi mạng hoặc 5xx khi cập nhật vẫn giữ dữ liệu đã tải. Phản hồi 401/403/404 xóa dữ liệu đã lưu của tài nguyên để luồng truy cập xử lý lại.
- RefreshNotice dùng chung cho danh sách, tài khoản, phòng kèo và chi phí. Khi lỗi, thông báo cho biết nội dung bên dưới đã được tải trước đó và có nút thử cập nhật lại.
- Hồ sơ không bị tháo khỏi cây React khi cập nhật thất bại. Có thêm nút cập nhật hồ sơ để tải lại thông tin và phiên đăng nhập mà giữ bản nhập đang sửa.
- Chi phí giữ biểu mẫu và bộ lọc khi cập nhật thất bại; thao tác ghi chờ tải lại thành công. Lỗi hết quyền vẫn được thông báo và không tiếp tục hiện các bảng chi phí đã mất quyền xem.
- `loading.tsx` cho tài khoản và kèo dùng chung trạng thái tải tĩnh. Theo tài liệu Next.js được cài trong dự án, điều hướng vẫn có thể ngắt và layout dùng chung vẫn tương tác được.
- Kiểm tra bổ sung tìm thấy nút Lọc rộng 43px khi chưa bật bộ lọc ở màn hình 320px. Đã đặt chiều rộng tối thiểu theo token compact 44px, không nới điều kiện kiểm thử.

## Kiểm chứng và giới hạn

Bộ kiểm thử Chrome bổ sung tình huống cập nhật chậm, 503, thử lại và hết phiên với API fixture. Kiểm tra giá trị cùng định danh phần tử DOM để phát hiện việc biểu mẫu bị tháo rồi tạo lại. Các trạng thái lỗi cập nhật được đo tại 320, 390, 768 và 1440px; ảnh lưu trong `.next/browser-artifacts/refresh-error-*.png`.

Detector Impeccable với các tệp giao diện vừa sửa trả `[]`. Kiểm tra định dạng, lint, TypeScript, 131 unit tests và production build đã đạt. Toàn bộ browser smoke đạt sau khi sửa vùng chạm nút Lọc, gồm tám nhóm luồng hiện có và các tình huống cập nhật nền mới. Báo cáo `ui-consistency-audit.json` ghi 144 lượt đo tại 320, 360, 390, 510, 768, 960, 1024, 1366, 1440 và 1920px; không phát hiện tràn ngang, vùng nhấn dưới 44px hoặc ô nhập dưới 16px trong các phần tử được đo.

Đã xem ảnh hồ sơ tại 390/1440px, lỗi cập nhật hồ sơ trên điện thoại và lỗi cập nhật chi phí trên desktop. Kiểm tra bố cục và vùng nhấn dùng `auditSurface` của browser smoke trên trạng thái có API fixture; không coi detector source là phép đo căn lề hoặc tương phản của giao diện đã dựng.

Đây là hoàn thiện giao diện hiện có, không phải chuyển sang starter của Taste. Các khác biệt và mục chưa đạt trong `docs/six-skills-polish-2026-12-26.md` vẫn còn hiệu lực; không tuyên bố đạt toàn bộ Taste. Kiểm thử Chrome và API fixture không thay thế kiểm thử production, điện thoại thật hoặc đo FPS trên thiết bị.
