# Hoàn thiện giao diện Chốt Kèo — 26/12/2026

Phạm vi: hoàn thiện ứng dụng hiện có theo Taste, Emil, GSAP, Impeccable, Unslop và nguồn thành phần ThreeUI. Giữ hệ màu biển, ảnh thật có sẵn, Manrope, cảnh tài khoản ngày/đêm và đèn mật khẩu. Vai trò từng bộ và hướng thiết kế nằm trong [DESIGN.md](../DESIGN.md).

## Thay đổi

| Khu vực | Kết quả |
| --- | --- |
| Kèo của tôi, hồ sơ, phòng kèo, chi phí | Dùng ResourceState chung cho tải ban đầu và lỗi tải. Khung skeleton tĩnh, có nhãn trạng thái và nút Thử lại; bố cục tự xuống dòng trên màn hình nhỏ. |
| Truy cập tài khoản và kèo | Dùng StatusCard với ảnh biển, tiêu đề và hành động rõ ràng. Đăng nhập lại giữ đích `/account/password` và thẻ `?tab=chi-phi`. |
| Chi phí | Hai yêu cầu khoản chi/số dư cùng thất bại chỉ báo lỗi một lần. Nút Thử lại tải lại dữ liệu; không tạo hay sửa giao dịch. |
| Chữ và biểu tượng | Tiêu đề trang làm việc dùng trọng lượng 600, dòng thoáng hơn. Mũi tên đầu/chân trang dùng chung SVG; số liệu có chữ số cùng độ rộng. |
| Biểu mẫu | Viền lỗi native xuất hiện sau tương tác; hỗ trợ `aria-invalid`. Giữ thông báo và hành vi xác thực native. Có quy tắc cho trường lỗi và mục điều hướng hiện tại trong chế độ tương phản cao. |
| Lời mời, khôi phục, trạng thái | Giảm nhãn trang trí trùng với tiêu đề. Trạng thái kiểm tra lời mời dùng cùng chỉ báo tải. |

ResourceState dùng CSS Module theo hướng dẫn Next.js đang cài để tránh lan kiểu sang trang khác. Skeleton không có shimmer, không mô phỏng dữ liệu thật và không thêm hệ điều khiển chuyển động. Các timeline GSAP, Flip, hiệu ứng đèn và chính sách giảm chuyển động hiện có được giữ.

## Kiểm tra

- Prettier toàn dự án: đạt.
- ESLint, không warning: đạt.
- TypeScript và production build Next.js 16.5.0: đạt.
- Unit test: 129/129 đạt.
- Chrome trên bản production cuối: đạt. Báo cáo có 123 lượt đo thuộc 38 giao diện/trạng thái, tại các chiều rộng 320, 360, 390, 768, 960, 1024, 1366, 1440 và 1920 px. Không phát hiện tràn ngang, nút được đo dưới 44 × 44 px hoặc trường nhập được đo có chữ dưới 16 px. Phép đo giới hạn ở các phần tử trong bộ kiểm tra, không đại diện cho mọi thành phần hay thiết bị vật lý.
- Bộ Chrome dùng Next production và API fixture, bao phủ khám phá, tài khoản, kèo, lịch nhóm, bình chọn, lịch trình, chuẩn bị, chi phí, lời mời, khôi phục, dữ liệu cá nhân và các màn hình trạng thái.
- Ca mới kiểm tra tải chậm, lỗi 503, Thử lại thành công, đích đăng nhập lại và hai lỗi chi phí không lặp thông báo.

Chạy lại bằng các script `format:check`, `lint`, `typecheck`, `test:unit`, `build` và `test:browser` trong package.json. Kiểm thử trình duyệt tạo ảnh và báo cáo tại `.next/browser-artifacts`; thư mục này được tạo lại sau mỗi lần build.

Đã xem ảnh trang kèo desktop/mobile, phòng kèo và các trạng thái tải/lỗi mới. Ảnh trạng thái: `resource-loading-mobile.png`, `resource-error-mobile.png`, `resource-error-desktop.png`. Báo cáo máy đọc được: `ui-consistency-audit.json`.

## Giới hạn

Chrome sử dụng API fixture cô lập, không dùng cơ sở dữ liệu chính thức. Chưa xác minh trên iPhone/Android vật lý, bàn phím mềm, trình đọc màn hình hoặc FPS trên điện thoại cũ. Quy tắc tương phản cao và viền trường lỗi đã được rà từ mã nguồn; không coi đó là nghiệm thu trên thiết bị hỗ trợ tiếp cận.

Không chạy lại hay xóa báo cáo Taste đã hết lượt. Các finding và khác biệt với starter được ghi ở [skill-integration-review.md](skill-integration-review.md); kiểm thử chức năng đạt không đồng nghĩa mọi quy ước Taste đã đạt.

Unslop: Damir Sokolovsky (@heydamir), CC BY 4.0. ThreeUI Community: Meng To, MIT, [giấy phép và nguồn](THREEUI-LICENSE.txt).
