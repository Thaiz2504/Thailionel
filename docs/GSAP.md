# GSAP trong Chốt Kèo

Bộ 8 skill chính thức nằm ở `.agents/skills/gsap-*`. Skill là hướng dẫn triển khai; thư viện chạy trên web là `gsap` và `@gsap/react` trong `package.json`.

## Phạm vi đang áp dụng

| Skill | Ứng dụng |
| --- | --- |
| `gsap-core` | Tween, easing, stagger, `quickTo` cho đèn; `matchMedia` cho parallax desktop. |
| `gsap-react` | `useGSAP`, ref giới hạn phạm vi, `contextSafe`, dọn hiệu ứng khi đổi trang hoặc chính sách chuyển động. |
| `gsap-timeline` | Phối hợp phần mở đầu trang chủ, vé gợi ý và các thành phần hiện cùng nhau. |
| `gsap-scrolltrigger` | Hiện các phần khi cuộn, parallax ảnh biển; tính lại vị trí khi nội dung đổi chiều cao. |
| `gsap-performance` | Transform/opacity, `quickTo`, bỏ parallax và đo Flip trên thiết bị nhẹ; theo dõi thay đổi có trì hoãn. |
| `gsap-utils` | Giới hạn góc đèn và tọa độ cuộn bằng `clamp`, truy vấn phần tử trong phạm vi thành phần. |
| `gsap-plugins` | Flip sắp xếp thẻ; ScrollToPlugin cuộn theo thao tác; DrawSVGPlugin cập nhật đường tiến trình kèo. |
| `gsap-frameworks` | Đã cài để tham khảo; dành cho Vue/Svelte, không áp dụng vào dự án React/Next.js này. |

## Các điểm triển khai

- `src/app/components/HomeMotion.tsx`: mở đầu, reveal, parallax và ScrollTrigger.
- `useIdeaGridMotion.ts`, `MoodTickets.tsx`, `TravelFilm.tsx`: thẻ khám phá, vé và hộp phim.
- `usePageScroll.ts`: tìm kiếm, ý tưởng ngẫu hứng, bảng so sánh và nút về đầu trang. Chỉ một chuyển động cuộn chạy tại một thời điểm; wheel, chạm, phím điều hướng hoặc chế độ giảm chuyển động ngắt tween. Chỉ chuyển focus khi cuộn hoàn tất; khôi phục kiểu cuộn sau khi dừng.
- `AppMotion.tsx`, `SiteNavigation.tsx`, `client.tsx`: chuyển trang, phần tử mới, menu và thông báo.
- `src/app/login/PasswordField.tsx` và hook đèn: bật/tắt hiển thị độc lập cho từng ô mật khẩu, tia sáng theo chuột ở chế độ đầy đủ.
- `src/app/trips/[tripId]/RoomNavigation.tsx`: gạch chân tab; `JourneyProgress.tsx`: đường SVG theo trạng thái Lấy lịch → Bình chọn → Chốt → Đóng, không chạy lại khi chỉ làm mới dữ liệu.

## Quy tắc chuyển động

Giữ cuộn tự nhiên của trình duyệt. Các liên kết neo thông thường vẫn dùng hành vi native. Không bọc toàn trang bằng ScrollSmoother, không chặn cuộn tay và không thêm plugin chỉ để đủ danh sách.

`MotionPreference.tsx` ưu tiên `prefers-reduced-motion`, nút dừng hiệu ứng và chế độ nhẹ (màn hình nhỏ, cảm ứng hoặc kết nối báo tiết kiệm dữ liệu/2G). Nội dung, biểu mẫu và trạng thái thật luôn có sẵn khi tắt chuyển động. SVG có nét tĩnh đúng trước hydration; số tiền và số thành viên không dùng đếm số trang trí.

Các plugin như Draggable, Inertia, MorphSVG và SplitText chưa được thêm vì chưa có tương tác cần chúng. “Áp dụng đầy đủ” ở đây là áp dụng các hướng dẫn phù hợp với sản phẩm, không phải chạy mọi plugin.

## Kiểm tra

Chạy `npm run build` rồi `npm run test:browser`. Bộ kiểm tra dùng Chrome/Edge với API fixture cô lập: desktop, cảm ứng, giảm chuyển động, dừng giữa chừng, focus, bố cục và các luồng nghiệp vụ. Nó không thay thế kiểm tra với Supabase thật hoặc đo hiệu năng trên điện thoại vật lý.
