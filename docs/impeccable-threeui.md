# Giao diện biển của Chốt Kèo

## Công cụ và nguồn

- [Impeccable](https://github.com/pbakaus/impeccable/tree/a6ee310ec2cd7dd51334d47a111dd25fc38ecdef) nằm trong `.agents/skills/impeccable` của dự án. Có thể kiểm tra bố cục thủ công theo hướng dẫn dưới đây. Website không cần chạy công cụ này khi phục vụ khách.
- Hai mẫu [ThreeUI Community](https://github.com/MengTo/threeui/tree/68802d5428071ada5c20db8094b1649e6bb770ed/src/shaders) được điều chỉnh để dùng với HTML và CSS hiện có. [Giấy phép MIT và đường dẫn nguồn](THREEUI-LICENSE.txt) đi kèm dự án.
- Manrope Variable 5.3.2 từ Fontsource gồm hai phần Latin và tiếng Việt, tổng cộng 32.920 byte. Tệp phông chữ và [giấy phép OFL](../public/fonts/LICENSE) nằm trong `public/fonts`.

## Cách phối hợp

Taste định hướng bố cục và cách dùng ảnh biển. Emil hướng dẫn phản hồi khi nhấn, điều hướng bằng bàn phím và thời lượng chuyển động. GSAP điều khiển chuyển động theo ngữ cảnh màn hình. Impeccable giúp đối chiếu vị trí các thành phần trên trang đã dựng.

| Khu vực | Cách triển khai |
| --- | --- |
| Trang chủ | Dùng lớp phủ để giữ chữ sáng trên ảnh biển. Nút tìm ý tưởng cuộn tới bộ lọc và chuyển tiêu điểm tới tiêu đề. Đường bay là chi tiết trang trí trên máy tính. |
| Cài đặt giao diện | Modern Toggle hiển thị dấu kiểm hoặc gạch ngang theo trạng thái thật của công tắc. Công tắc dùng chung phần hiển thị với tính năng tự cập nhật trong phòng kèo. Trạng thái của mỗi công tắc độc lập. Phát video bằng tay giữ nguyên lựa chọn hiệu ứng. |
| Tài khoản và kèo | Nút chính lấy cảm hứng từ Lumen. Giữ cách phân biệt thao tác phụ và thao tác nguy hiểm. Nút đèn pin hoạt động riêng cho từng ô mật khẩu. |
| Trạng thái tác vụ | Có chữ và biểu tượng khi báo kết quả. Biểu tượng đang tải chỉ xoay khi hiệu ứng được bật và hệ thống cho phép chuyển động. |

Các quy tắc trình bày dùng chung nằm trong [coastal.css](../src/app/coastal.css). Hai thành phần ThreeUI không cần thêm Three.js hoặc WebGL.

## Cỡ chữ trên máy tính

Từ chiều rộng 960 px với thiết lập mặc định của trình duyệt, mở **Cài đặt giao diện → Cỡ chữ trên máy tính**. Cỡ **Tự động** điều chỉnh theo chiều rộng, khoảng 18 px ở 1366 px và 19 px ở 1920 px. **Gọn** dùng 100% cỡ chữ gốc, **Lớn** dùng 125%. Trình duyệt vẫn có thể phóng to trang.

Lựa chọn lưu trong trình duyệt với khóa chotkeo:text-size và đồng bộ giữa các thẻ cùng nguồn. Nếu trình duyệt chặn lưu trữ, lựa chọn chỉ áp dụng trong phiên trang hiện tại. Ở màn hình hẹp, trang giữ cỡ chữ mặc định riêng. Khi thay đổi kiểu chữ, hãy kiểm tra cả chữ ẩn và chữ được soi sáng trong ô mật khẩu.

## Bộ lọc, chuyển động và kết nối

- **Kèo của tôi** giữ ô tìm kiếm luôn hiện. Trên điện thoại, mở nút **Lọc** để đổi trạng thái và thứ tự. Số trên nút cho biết có bao nhiêu lựa chọn khác mặc định.
- **Hiệu ứng** cho ý tưởng, danh sách kèo và khoản chi dùng chung [useListMotion](../src/app/components/useListMotion.ts). Mỗi lượt lấy tối đa 12 phần tử gần màn hình để chuyển động. Khi dùng bàn phím hoặc tắt hiệu ứng, danh sách đổi ngay.
- **Tự cập nhật** dừng hẹn giờ khi thẻ trình duyệt bị ẩn hoặc thiết bị báo mất kết nối. Khi quay lại, ứng dụng kiểm tra tác vụ đang chạy và nội dung chưa lưu trước khi tải dữ liệu. Kiểm thử Chrome mô phỏng sự kiện mất mạng và kết nối lại.

## Kiểm tra lại

Chạy `npm.cmd run verify` trong PowerShell tại thư mục dự án. Để kiểm tra riêng từng bước, chạy lần lượt các lệnh sau.

```powershell
npm.cmd run typecheck
npm.cmd run test:unit
npm.cmd run build
npm.cmd run test:browser
```

Để đo căn lề, khởi động trang bằng `npm.cmd run start` rồi mở PowerShell thứ hai tại thư mục dự án.

```powershell
.\.agents\skills\impeccable\scripts\impeccable.cmd measure align 'http://127.0.0.1:3000/'
```

Ở kích thước 1440 × 900, phép đo trang chủ ban đầu báo một chỗ lệch khoảng 41 px. Sau khi chỉnh, công cụ không báo lệch trong 154 cặp thành phần trên trang chủ.

Bộ kiểm tra Chrome dùng dữ liệu mô phỏng. Báo cáo `.next/browser-artifacts/ui-consistency-audit.json` ghi nhận 92 trường hợp thuộc 24 giao diện và trạng thái. Các chiều rộng được lấy mẫu là 320, 360, 390, 768, 1024, 1440 và 1920 px. Trong phạm vi phần tử được kiểm tra, không có trang tràn ngang, vùng nhấn dưới 44 × 44 px hoặc ô nhập có cỡ chữ dưới 16 px. Đây là kiểm tra trong trình duyệt trên máy tính, chưa đo trên điện thoại vật lý.
