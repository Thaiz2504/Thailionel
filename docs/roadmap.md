# Lộ trình đưa Chốt Kèo vào hoạt động

Theo dõi theo điều kiện nghiệm thu. Bản dựng chạy cục bộ và bản phát hành công khai được xác minh riêng.

| Giai đoạn | Sản phẩm bàn giao | Điều kiện nghiệm thu |
| --- | --- | --- |
| 1. Nền tảng | Git cục bộ, ESLint, Prettier, CI, chính sách trình duyệt và cấu hình phát hành | npm run verify đạt. Xem [quy trình phát hành](production.md) để kiểm tra tên miền và proxy khi có hosting. |
| 2. Tài khoản | Hồ sơ, đổi mật khẩu, thu hồi phiên, khôi phục email | Kiểm tra hai thiết bị, đăng xuất từng phiên, mã hết hạn và mã dùng lại. Xác minh bằng hộp thư thử trước khi bật gửi thư thật. |
| 3. Thông báo | Hộp thông báo, trạng thái đã đọc, cập nhật nhóm | Hai thành viên nhận đúng sự kiện, không lặp khi kết nối lại và không nhận nội dung kèo khác. |
| 4. Lịch trình | Lịch theo ngày, bản đồ, QR lời mời | Kiểm tra quyền chỉnh sửa, thứ tự hoạt động, quét QR và thu hồi lời mời. |
| 5. Tài chính | Hạn mức dự trù, thống kê chi tiêu, hóa đơn và thông tin chuyển khoản | Đối chiếu tổng tiền và phân quyền xem hóa đơn. Chỉ xác nhận thanh toán theo quy trình được hai bên kiểm chứng. |
| 6. Quản trị | Phân quyền máy chủ, nhật ký, tiếp nhận báo cáo | Kiểm thử từ chối tài khoản thường và ghi nhật ký thao tác của quản trị viên. |
| 7. Trải nghiệm | Giao diện tối, cài đặt ứng dụng, SEO trang công khai | Kiểm tra trên thiết bị thật, bảo đảm dữ liệu cá nhân không được lưu dùng chung sau khi đổi tài khoản. |
| 8. Vận hành | Tên miền HTTPS, phát hành thử, giám sát, sao lưu, kiểm thử tải và phục hồi | Kiểm tra cấu hình trên máy chủ, chạy CI gồm PostgreSQL, thử cảnh báo và phục hồi bản sao trước khi mở công khai. |

## Mốc kiểm tra đầu tiên

- Đã khởi tạo nhánh main cục bộ. Chưa tạo commit, gắn kho từ xa hoặc phát hành.
- Địa chỉ máy phát triển là HTTP cục bộ. Cần xác nhận tên miền và chuỗi proxy trong môi trường triển khai.
- Cấu hình email còn trống và xác nhận email đang tắt. Không yêu cầu xác minh email cho tài khoản mới trước khi có dịch vụ gửi thư hoạt động.
- Kiểm tra GitHub Actions và PostgreSQL tích hợp cần được ghi nhận riêng. Không dùng dữ liệu Neon chính thức làm dữ liệu thử nghiệm.

## Giai đoạn 2 · Hồ sơ và phiên đăng nhập

- Vào **Kèo của tôi → Hồ sơ** để đổi tên, chọn một trong bốn ảnh phong cảnh hoặc chữ cái đầu. Tên trong các kèo đã tham gia được giữ nguyên.
- Tại **Bảo mật**, đối chiếu trình duyệt, hệ điều hành và giờ đăng nhập (GMT+7). Mỗi phiên có thể được đăng xuất riêng. Phiên cũ thiếu dữ liệu trình duyệt vẫn có thể thu hồi. Đổi mật khẩu thành công sẽ kết thúc tất cả phiên.
- Kiểm thử cục bộ dùng nhiều phiên trên PostgreSQL cô lập, bộ gửi thư thử và Chrome với dữ liệu mẫu. Trước khi phát hành, thử lại bằng hai thiết bị thật và [cấu hình Gmail](gmail-password-recovery.md) trên môi trường thử nghiệm. Khi chưa có Gmail, chức năng gửi mã trong hồ sơ bị ẩn.

## Giai đoạn 3 · Thông báo trong kèo

- Mở một kèo và chọn **Thông báo** cạnh liên kết quay lại. Có thể lọc **Chưa đọc**, đánh dấu từng tin hoặc tất cả. Hộp tin hiển thị tối đa 30 cập nhật gần nhất từ lúc tham gia, bỏ qua thao tác của chính mình.
- Trang tổng quan tải thông báo cùng dữ liệu kèo. Khi bật tự cập nhật, trang kiểm tra mỗi 15 giây và khi có mạng trở lại. Việc cập nhật tạm dừng khi đang sửa biểu mẫu hoặc ẩn thẻ. Hộp tin không gửi thông báo đẩy khi đóng trang.
- Chỉ người tổ chức nhận tin gửi phiếu. Nội dung phiếu, ngân sách, số tiền và đường dẫn khôi phục không có trong hộp tin. Nhật ký quản trị vẫn tách riêng.
- Trình duyệt lưu mã các tin đã đọc theo kèo và thành viên. Các thẻ cùng trình duyệt nhận thay đổi. Thiết bị khác có trạng thái riêng. Khi chặn lưu trữ, dấu đã đọc chỉ tồn tại trong lần mở trang.
- Khi nghiệm thu, mở hai trình duyệt bằng hai thành viên của cùng kèo. Thêm khoản chi ở trình duyệt thứ nhất rồi kiểm tra tin mới ở trình duyệt thứ hai. Đánh dấu đã đọc, ngắt và nối mạng, kiểm tra không có tin trùng. Mở kèo khác để đối chiếu phạm vi hiển thị.

## Giai đoạn 4 · Lịch trình, bản đồ và mã mời

- Trước khi chạy bản mới trên một cơ sở dữ liệu cũ, áp dụng `supabase/migrations/0005_itinerary.sql` một lần. Với cấu hình cục bộ, chạy `node --env-file=.env.local scripts/install-itinerary.mjs`. Cài mới bằng toàn bộ thư mục migrations đã bao gồm bảng này.
- Sau khi chốt phương án, chọn **Lịch trình** trong thanh đi nhanh. Chủ kèo thêm, sửa, chuyển ngày hoặc xóa hoạt động. Mỗi chuyến có tối đa 200 hoạt động và chỉ cho sửa khi đang ở trạng thái đã chốt. Thành viên xem cùng lịch theo thứ tự giờ và nhận thông báo thay đổi.
- **Xem bản đồ** tải Google Maps với địa điểm đã nhập. Dùng địa chỉ kèm tỉnh, thành để tránh địa danh trùng tên. **Chỉ đường** mở ứng dụng hoặc trang Google Maps. Kiểm tra địa điểm thực tế trước khi xuất phát.
- Trong **Mời bạn → Mở quản lý link mời**, chủ kèo có thể tải QR dạng PNG. Mã chứa liên kết mời nên chỉ chia sẻ trong nhóm. Khóa liên kết để tạm dừng hoặc thay liên kết để vô hiệu hóa mã cũ. Khi dùng điện thoại khác máy chủ, mở web qua tên miền hoặc địa chỉ mạng mà điện thoại truy cập được trước khi tạo mã. Địa chỉ localhost hoặc 127.0.0.1 chỉ dùng trên chính máy đó.

## Giai đoạn 5 · Chi phí chuyến đi

- Khi nâng cấp cơ sở dữ liệu khác, áp dụng `supabase/migrations/0006_trip_finance.sql` trước khi khởi động bản mới. Có thể chạy `node --env-file=.env.local scripts/install-itinerary.mjs --finance` nếu đã cấu hình đúng cơ sở dữ liệu đích.
- Trong **Chi phí → Ngân sách nhóm**, người tổ chức đặt hạn mức cho cả chuyến. Mốc cảnh báo là 80%, chạm hạn mức và vượt hạn mức. Hệ thống vẫn cho ghi chi phí thực tế. Biểu đồ theo ngày hoặc người trả lấy tất cả khoản chi chưa xóa, độc lập với bộ lọc danh sách. Các khoản hoàn trả không cộng vào tổng chi.
- Mỗi khoản chi có một ảnh hóa đơn. Người được sửa khoản chi có thể đính kèm, thay hoặc xóa ảnh khi kèo đã chốt và chưa đóng. Tệp đầu vào là JPG, PNG hoặc WebP tối đa 12 MB. Ảnh được thu nhỏ và lưu ở dạng JPEG tối đa 512 KiB. Mọi thành viên có quyền xem sổ chi phí đều có thể xem ảnh. Che thông tin riêng trước khi tải và giữ bản gốc nếu cần.
- Tại **Số dư của bạn → Thông tin nhận tiền của tôi**, mỗi người tự lưu ngân hàng, số tài khoản và tên chủ tài khoản theo kèo. Số tài khoản được giữ dưới dạng chữ số để bảo toàn số 0 ở đầu. Chỉ người có thể trả tiền cho thành viên đó mới được nhận thông tin này ngoài chính chủ. Khi gỡ hoặc ẩn danh thành viên, thông tin nhận tiền và ảnh do họ tải lên sẽ được xóa.
- Người trả kiểm tra tên người nhận trong ứng dụng ngân hàng, chuyển tiền bên ngoài trang web, rồi ghi nhận trong kèo. Người nhận đối chiếu và xác nhận. Chốt Kèo không kết nối ngân hàng hoặc tự xác nhận thanh toán.
