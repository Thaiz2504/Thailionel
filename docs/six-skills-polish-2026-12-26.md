# Hoàn thiện sáu nhóm hướng dẫn — 26/12/2026

Phạm vi: hoàn thiện giao diện và tương tác của ứng dụng hiện có. Giữ nhận diện biển, ảnh có sẵn, Manrope, cảnh tài khoản và đèn mật khẩu. Đây là đợt hoàn thiện, không đổi mô hình nghiệp vụ, dữ liệu, dịch vụ email hay môi trường phát hành.

## Thiết kế và triển khai

Sản phẩm phục vụ nhóm bạn chọn ngày, bình chọn, lên lịch trình và đối chiếu chi phí. Giọng giao diện gần gũi, rõ ràng, bình tĩnh. Ảnh biển, màu navy và mũi tên nét mảnh tiếp tục là dấu hiệu nhận diện. Trang khám phá dùng khoảng cách thoáng; trang tác vụ giữ nội dung và trạng thái dễ đọc.

| Nhóm | Áp dụng cụ thể |
| --- | --- |
| Taste | Thống nhất hình học nút cùng vai trò; căn lề logo, mô tả và dòng kết chân trang; điều chỉnh khoảng cách section, khoảng đệm phần phim và chỉ dẫn dưới hero. |
| Emil | Nút biểu tượng có kích thước riêng; nút có nhãn dùng token 48px; thao tác bàn phím không làm nút co lại hoặc phát chuyển động công tắc. Giữ vùng nhấn và focus native. |
| GSAP | Chỉ ảnh đã tải xong mới tham gia timeline hành trình. Ảnh đang tải giữ nền xem trước của Next.js; không tạo tween mới trong callback tải ảnh hoặc phát lại hướng dẫn. |
| Impeccable | Đo căn lề bằng trình duyệt, kiểm tra màn hình nhỏ và chữ phóng lớn; bảo vệ trạng thái bật/tắt của công tắc trong chế độ tương phản cao; chạy detector và kiểm thử luồng sử dụng. |
| Unslop | Bỏ số thứ tự không có ý nghĩa trong hỏi đáp, căn câu trả lời với câu hỏi, dùng SVG cùng bộ nét. Giữ số thứ tự trong quy trình bốn bước vì chúng biểu thị trình tự thật. |
| ThreeUI Community | Tiếp tục dùng Lumen CTA và Modern Toggle đã tích hợp. Công tắc dùng màu hệ thống Canvas/ButtonText/Highlight trong forced colors, chỉ chuyển động khi người dùng cho phép. Không thêm Three.js/WebGL. |

ThreeUI là nguồn thành phần MIT đã được điều chỉnh cho dự án, không phải một skill độc lập. Giấy phép và nguồn tại [THREEUI-LICENSE.txt](THREEUI-LICENSE.txt). Không có thư viện runtime mới.

## Quy ước dùng chung

- Token nút: `--control-size`, `--control-size-compact`, `--control-padding-block`, `--control-padding-inline`, `--control-line-height`.
- Nút có nhãn mặc định tối thiểu 48px; nút biểu tượng giữ vùng nhấn tối thiểu 44px. Nội dung dài được xuống dòng, không khóa chiều cao bằng một giá trị cố định.
- Cùng vai trò trên trang khám phá dùng cùng chiều cao, line-height và bán kính. Nút lọc và liên kết trong thẻ vẫn có vai trò riêng.
- Chân trang dùng chung chiều rộng, lề và safe area với khung đọc; các cột có thể co khi tên hoặc nhãn dài.
- Ảnh hành trình nhập tĩnh và dùng `placeholder="blur"` do Next.js tạo từ chính ảnh gốc. Vẫn lazy-load; không thêm preload cạnh tranh với ảnh hero.
- Chỉ biến đổi transform/opacity cho chuyển động ảnh; giữ vị trí chữ, nút và khung ảnh. Khi giảm chuyển động hoặc dừng hiệu ứng, giao diện vẫn đầy đủ.

## Kiểm chứng

Đã bổ sung kiểm thử Chrome cho chiều cao các nút cùng vai trò, lề chân trang, biểu tượng hỏi đáp, công tắc sau khi dừng hiệu ứng và sự phân biệt núm/rãnh trong forced colors. Bộ kiểm thử tiếp tục kiểm tra các luồng tài khoản, chuyến đi, lịch, bình chọn và chi phí với API fixture.

Detector Impeccable trả `[]`. Phép đo `measure align` tại 1440×900 cho chân trang trả 0 finding trên 12 phần tử và 5 cặp liên quan. Đây là các phép đo trong phạm vi đã chọn, không phải chứng nhận mọi màn hình đều hoàn hảo.

Kiểm thử cũng phát hiện token chiều cao nút chung làm nút Về đầu trang cao hơn chiều rộng. Đã sửa bằng kích thước compact riêng cho nút Về đầu trang và nút đóng phim, giữ kiểm tra hình dạng và vùng chạm thay vì nới điều kiện nghiệm thu.

Kết quả bản cuối: format check, TypeScript, lint, production build và 131 unit tests đạt. Toàn bộ browser smoke đạt, kèm 131 lượt đo giao diện tại các chiều rộng 320, 360, 390, 510, 768, 960, 1024, 1366, 1440 và 1920px. Trong các phần tử được đo không phát hiện tràn ngang, vùng nhấn dưới 44px hoặc trường nhập dưới 16px. Chữ phóng 200%, công tắc forced colors và các luồng nghiệp vụ tiếp tục hoạt động trong bộ kiểm tra.

Đã xem ảnh hero desktop/mobile, hành trình mobile và chân trang ở 1440/390px. Các ảnh và báo cáo nằm trong `.next/browser-artifacts`, gồm `footer-1440.png`, `footer-390.png`, `cach-hoat-dong-mobile.png` và `ui-consistency-audit.json`. Công cụ `shot` không đưa trang đến hash hỏi đáp trong lần chụp này, nên không coi các ảnh có đường dẫn `shots/faq` là bằng chứng hình ảnh của hỏi đáp; phần hỏi đáp được kiểm tra cấu trúc và tương tác bằng browser smoke.

## Kết quả Taste và giới hạn

`GATE: OPEN 70 (rounds used up)`, kèm 20 cảnh báo, không có waiver và không có bước kiểm tra bị crash. Báo cáo trước đợt này có 72 mục mở và 17 cảnh báo. Số lượng này không phải số lỗi nghiệp vụ, cũng không thay thế đánh giá luồng sử dụng.

Danh sách nguyên vẹn, vị trí, kích thước màn hình và hướng sửa nằm trong [báo cáo Taste](six-skills-taste-audit-2026-12-26.json): `open` chứa 70 mục chưa đạt, `found.warns` chứa 20 cảnh báo. Không sửa checker hoặc ẩn phần tử để giảm số đếm.

Các nhóm còn lại gồm căn lề/cột, độ dài và cách đặt tên nội dung, nhiều kích thước nút theo vai trò, khoảng cách giữa section, chiều cao một/hai màn hình, nhận diện asset motion và moment theo starter. Một số yêu cầu khác với thiết kế ứng dụng đang giữ; chúng vẫn được báo là chưa đạt, không coi khác biệt là đã vượt kiểm tra.

Skill Taste tại `.agents/skills/design-taste-frontend/SKILL.md` quy định “three rounds at most”; lượt này dùng hết vòng kiểm tra thứ ba của phiên đang mở, nên gate yêu cầu dừng sửa và công khai các mục còn mở. Không tuyên bố đã hoàn tất mọi quy ước của sáu nhóm hoặc đủ điều kiện phát hành công khai chỉ từ đợt hoàn thiện này.

Kiểm thử trình duyệt dùng Chrome mô phỏng kích thước và API fixture; không xác nhận FPS trên điện thoại thật, trình đọc màn hình hoặc cấu hình production.
