# Hoàn thiện chuyển động — 26/12/2026

Phạm vi: hoàn thiện giao diện Chốt Kèo hiện có, giữ ảnh biển, Manrope, màu xanh và các luồng nghiệp vụ. Trang khám phá phục vụ giới thiệu sản phẩm; các trang tài khoản, lịch, bình chọn và chi phí ưu tiên thao tác nhanh.

## Chuyển động chủ đạo

Phần “Lên kèo trong 4 bước” có đường nối chạy từ trên xuống theo đúng thứ tự mời bạn, chọn ngày, chốt lịch và chia tiền. Biểu tượng xuất hiện cùng đường nối; ảnh biển đang trong màn hình thu nhẹ từ 1.035 về 1. Nội dung, tiêu đề, nút và khung ảnh không di chuyển. Đây là một lần giới thiệu quy trình, không biểu thị tiến độ thực tế của một chuyến đi.

- Một timeline GSAP, tổng thời gian tối đa 0.75 giây; đường nối 220ms, biểu tượng 240ms, ảnh 720ms.
- Chỉ bắt đầu khi nhóm hướng dẫn đi vào vùng nhìn thấy. Không đặt opacity 0 cho nội dung trước khi cuộn.
- Chạy một lần cho mỗi lần mở trang. Cuộn lại, đổi chất lượng hoặc bật lại hiệu ứng không phát lại phần đã xem.
- Bàn phím, focus vào hướng dẫn, chuyển sang tab khác hoặc cuộn khỏi nhóm hướng dẫn kết thúc timeline ngay.
- Chế độ giảm chuyển động, nút dừng, màn hình nhỏ, cảm ứng và kết nối tiết kiệm dữ liệu giữ đường nối và ảnh tĩnh.
- `useGSAP` quản lý scope và hoàn nguyên; observer và các listener được gỡ khi unmount hoặc đổi chế độ.
- Chỉ tween `transform` và `opacity`; không cập nhật React state mỗi frame, không thêm thư viện hay video tự tải.
- Đường nối là trang trí với `aria-hidden`; chế độ forced colors dùng `CanvasText`.

## Áp dụng các bộ hướng dẫn

| Nhóm | Áp dụng trong đợt này |
| --- | --- |
| Taste, Unslop | Giữ nhận diện và ảnh thật có sẵn; một điểm nhấn trong quy trình; bỏ hai viền nhấn cạnh thông báo chưa đồng nhất. |
| Impeccable | Chọn phạm vi hoàn thiện, đọc craft floor, chạy detector và kiểm tra giao diện thực bằng Chrome. |
| Emil, Interrupt UI, Mobile Native | Nội dung đọc ngay; bàn phím ngắt hiệu ứng; cảm ứng giữ bản tĩnh. |
| Animation Performance, GSAP Performance | Giới hạn số phần tử, thời gian và vùng ảnh; chỉ dùng transform/opacity. |
| GSAP Core, Timeline, React | Timeline có nhãn, stagger biểu thị thứ tự, selector theo scope, cleanup tự động. |
| GSAP ScrollTrigger, Plugins, Utils, Frameworks | Giữ các tích hợp sẵn có; hiệu ứng mới không cần pin, scrub, plugin bổ sung hay tích hợp framework khác. |

Skill là hướng dẫn phát triển, không phải danh sách thư viện cần đưa hết vào runtime. Đợt này không thay thế toàn bộ giao diện bằng starter và không xác nhận mọi quy ước của từng skill đã đạt.

## Kiểm tra

`tests/smoke/browser.ts` bổ sung kiểm tra nội dung đứng yên trong timeline, ngắt bằng bàn phím, dọn transform và không phát lại khi cuộn trở lại. Ảnh `journey-story-active.png` và `journey-story-settled.png` được tạo trong `.next/browser-artifacts` khi chạy kiểm thử trình duyệt.

Chạy TypeScript, ESLint, unit tests, production build và browser smoke trước khi báo kết quả. Giả lập Chrome kiểm tra được bố cục và hành vi; độ mượt trên GPU điện thoại tầm trung vẫn cần đo trên thiết bị thật.

Kết quả đợt này: format check, TypeScript, ESLint, 131 unit tests, production build và toàn bộ browser smoke đều qua. Detector Impeccable chỉ ra hai kiểu viền nhấn cạnh trong thông báo lịch rảnh và lưu phiếu; đã loại bỏ, giữ nguyên thông tin và trạng thái.

Kiểm tra Taste còn phát hiện selector ghi chú thẻ gợi ý trong `motion.css` có specificity cao hơn lớp giao diện coastal. Đã giảm specificity bằng `:where`, để cỡ chữ 1rem, màu `#304d60` và line-height 1.6 từ thiết kế coastal được áp dụng đúng.

Đã ghi screencast Chrome ở cùng vùng 1366×1000 cho chế độ thường và giảm chuyển động, kèm các mốc ảnh, filmstrip và thông số quan sát tại `.next/motion-review/normal` và `.next/motion-review/reduced`. Reviewer độc lập chấp nhận riêng đường nối, biểu tượng và phương án giảm chuyển động. Không suy rộng kết quả thành đánh giá độ mượt toàn trang. Ở lần cuộn tức thì, ảnh lazy xuất hiện sau khung đầu tiên, nên độ liên tục của phần ảnh chưa được xác nhận. Các đường ngắt khi đổi tab, ra ngoài màn hình, nhận focus và đổi chế độ trực tiếp mới được rà soát mã; browser smoke đã kiểm tra riêng ngắt bằng bàn phím và không phát lại.

## Các mục chưa đạt Taste

`GATE: FAIL 72 (round 2 of 3)`, cùng 17 cảnh báo. Đã chạy lại trên bản build có sửa CSS: không còn phát hiện `text-contrast`. Không thêm waiver, sửa checker hoặc ẩn nội dung. Danh sách đầy đủ, vị trí, kích thước màn hình và hướng sửa nằm trong [báo cáo kiểm tra](taste-audit-2026-12-26.json), tại trường `open`; cảnh báo ở `found.warns`.

Các nhóm còn lại gồm căn lề/cột, khoảng cách, chiều cao và nhịp section, nút có nhiều kích thước, số hành động ở hero, cùng quy ước nội dung, hình ảnh và asset của starter. Ví dụ checker đòi mỗi section cao đúng một hoặc hai màn hình và nhận diện lớp motion theo đường dẫn asset riêng của Taste; ứng dụng hiện dùng chiều cao tự nhiên và GSAP/CSS tích hợp Next.js. Đây vẫn là những mục chưa đạt bộ kiểm tra, không được coi là đã vượt qua. Đợt hoàn thiện này chưa đồng nghĩa đạt toàn bộ các skill hoặc hoàn tất toàn bộ thiết kế của dự án.
