# Nâng cấp tương tác ngày 12/12/2026

Phạm vi: bảng so sánh ý tưởng và điều hướng di động, giữ giao diện biển, GSAP và đèn mật khẩu.

| Bộ hướng dẫn | Áp dụng |
| --- | --- |
| Taste | Bảng có thứ bậc rõ, nhãn hàng cố định, đọc trọn một ý tưởng ở 320/390px; điều khiển có tên truy cập và vùng chạm 44px. |
| Emil | Phản hồi ngắn; bàn phím và reduced motion đổi ngay; không khóa nút trong lúc chạy hiệu ứng; giữ ý định khi bấm liên tục. |
| GSAP | ScrollToPlugin cuộn từng cột trong 180–240ms, dùng ref và lifecycle cleanup. Chạm, wheel, phím hoặc thay đổi kích thước ngắt tween; không tua ngược vị trí khi cleanup. |

## Thay đổi

- `ComparisonViewport.tsx` cung cấp nút trước/sau khi bảng thật sự tràn; vô hiệu hóa ở đầu/cuối, hỗ trợ cuộn ngang tự nhiên. Cột ý tưởng vừa với vùng đọc còn lại bên cạnh nhãn hàng.
- Nút chuyển đến đầu cột kể cả sau khi cuộn dở; bấm nhanh nhiều lần giữ đúng đích mong muốn và retarget từ vị trí hiện tại. Không tự chuyển focus.
- Nhãn hàng có nền trắng hoặc màu biển nhạt đúng với hàng dự trù nhóm, tránh mất ngữ cảnh khi xem cột sau. Desktop đủ rộng thì ẩn điều khiển cuộn.
- Menu đóng khi bấm ngoài, focus rời ra ngoài hoặc chuyển trang. Escape hoạt động cả khi focus đang ở nút mở và trả focus về đúng nút; bấm ngoài không giành focus.

## Kiểm tra

Build production/TypeScript và Chrome với API fixture. Các ca bổ sung kiểm tra nhãn không dịch chuyển, một cột nằm trọn ở 320/390px, biên đầu/cuối, bấm nhanh hai lần, ngắt bằng chạm và thao tác bàn phím; kiểm tra Escape từ nút mở, bấm ngoài bằng cảm ứng và focus ra ngoài menu. Bộ cũ vẫn kiểm tra đăng nhập, đèn mật khẩu, lịch rảnh, bình chọn, chi phí và dữ liệu nháp.

Kết quả cuối: **build đạt; khám phá và 8 nhóm kiểm thử Chrome đạt**. Kiểm tra vùng chạm mật khẩu yêu cầu kích thước bố cục ít nhất 44px, đồng thời cho phép sai số DOMRect 0,1px khi có vị trí phân số, tránh báo sai do làm tròn trong lúc chuyển trang.

Ảnh giao diện: `.next/browser-artifacts/comparison-desktop.png`, `comparison-mobile.png`. Giả lập không thay thế kiểm tra bàn phím mềm, cảm giác chạm và Safari/Android trên máy thật.

Đợt này dùng kiểm tra tương tác và ảnh chụp của các thành phần thay đổi, không chạy lại toàn bộ checker Taste. Kết quả Taste tổng thể trước đó vẫn còn mở, xem `docs/mobile-taste-audit.md`; không coi kiểm thử chức năng đạt là toàn bộ quy ước Taste đã đạt.
