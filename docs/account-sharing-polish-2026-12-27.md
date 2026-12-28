# Hoàn thiện tài khoản và chia sẻ — 27/12/2026

Đợt này tiếp tục hoàn thiện ứng dụng Chốt Kèo hiện có. Giữ nhận diện biển, Manrope, ảnh, cảnh tài khoản và đèn mật khẩu; ưu tiên khả năng hoàn thành thao tác và bảo toàn bản nhập.

## Áp dụng các nhóm skills

| Nhóm | Áp dụng |
| --- | --- |
| Design Taste | Giữ bố cục và thành phần thật của sản phẩm; kiểm tra giao diện đã dựng, không thêm số liệu hoặc trang trí giả. |
| Impeccable | Harden các tình huống cập nhật từ thiết bị khác, nhấn gửi liên tiếp, lỗi mật khẩu và trình duyệt từ chối clipboard. |
| Unslop | Dùng chung một hook clipboard; hướng dẫn ngắn, thông báo sao chép thành công chỉ xuất hiện sau khi trình duyệt xác nhận. |
| Emil Design Engineering | Tác vụ bàn phím phản hồi ngay; bản nhập không bị ghi đè khi có dữ liệu mới; thông báo lỗi gắn với trường cần sửa. |
| Mobile Native | Nội dung sao chép thủ công nằm trong ô nhập có nhãn, được chọn sẵn; tiếp tục đo cỡ chữ, vùng nhấn và tràn ngang trên viewport nhỏ. |
| Animation Performance | Không thêm vòng lặp, animation bố cục hay state cập nhật theo frame. Bỏ chuyển động không gian của hộp phim khi kích hoạt bằng bàn phím. |
| GSAP Core, React, Performance | Giữ useGSAP, scope và cleanup hiện có. Nhánh bàn phím dùng cùng cơ chế giải phóng dialog, dừng video và trả focus. |
| Review Animations, Interrupt UI | Kiểm tra nhánh bàn phím và các luồng đóng phim, Escape, giảm chuyển động và cuộn có thể ngắt trong bộ kiểm thử hiện có. |

Các skills cho nền tảng hoặc dịch vụ không tham gia thay đổi này không được đưa vào runtime. Không cài thêm thư viện hoặc thay hệ chuyển động chỉ để tăng số lượng skills.

## Thay đổi chức năng

- Hồ sơ nhận tên và ảnh mới từ máy chủ đối với từng trường chưa được sửa. Nếu đang nhập tên hoặc chọn ảnh khác, giữ đúng bản nhập đó và chỉ cập nhật các trường còn lại. Mốc dữ liệu đã lưu được cập nhật để nút Lưu thay đổi đối chiếu đúng.
- Lưu hồ sơ và đổi mật khẩu có khóa gửi tức thì bằng ref, chặn hai sự kiện submit trong cùng lượt trước khi React kịp hiển thị busy. Biểu mẫu có aria-busy.
- Ô mật khẩu mới/nhập lại đánh dấu aria-invalid và trỏ aria-describedby đến thông báo lỗi của trang tài khoản; các màn hình mật khẩu khác giữ cách mô tả hiện có.
- Link mời, link khôi phục, tóm tắt chuyến đi và số tài khoản dùng chung useClipboard. Khi bị từ chối quyền, focus và chọn nội dung trong ô có nhãn để người dùng sao chép thủ công. Số tài khoản giữ số 0 ở đầu.
- Kết quả clipboard cũ không cập nhật giao diện sau khi nội dung đổi hoặc component đã unmount. Nhấn liên tiếp khi một yêu cầu đang chờ không tạo thêm yêu cầu clipboard.
- Thông báo hướng dẫn sao chép thủ công dùng biểu tượng thông tin, không dùng dấu xác nhận đã sao chép.

## Rà soát chuyển động

| Trước | Sau | Lý do |
| --- | --- | --- |
| Hộp phim chạy tween mở/đóng ngay cả khi thao tác bằng bàn phím | Bàn phím mở/đóng tức thì; chuột và cảm ứng giữ chuyển động hiện có | Không trì hoãn thao tác bàn phím; cùng cơ chế cleanup và phục hồi focus |

| Vị trí | Ngắt bằng | Kết quả cần kiểm tra | Xử lý |
| --- | --- | --- | --- |
| Hộp phim | Escape khi mở, bật giảm chuyển động khi đóng | Dialog đóng, video dừng, cuộn được giải phóng và focus quay lại nút mở | Giữ cleanup chung; nhánh bàn phím kết thúc ngay |
| Cuộn có chủ đích | Bàn phím, con trỏ, cảm ứng | Ngừng cuộn tự động, không lấy lại focus sau khi người dùng ngắt | Giữ usePageScroll hiện có và kiểm thử hồi quy |

Phạm vi đánh giá là thay đổi của đợt này và các kiểm thử có liên quan, không phải chứng nhận toàn bộ animation của ứng dụng. Không có video quay chậm hoặc phép đo FPS trên thiết bị thật.

Kết luận Review Animations: **Approve trong phạm vi thay đổi này**, dựa trên source và browser smoke. Các kiểm thử cuộn có thể ngắt, Escape, giảm chuyển động, dừng video và trả focus tiếp tục đạt; nhánh bàn phím mới được kiểm tra không có inline transform mở phim.

## Kiểm chứng

- Bốn unit tests mới kiểm tra hòa giải từng trường của hồ sơ; tổng 135 unit tests đạt.
- Format check, lint, TypeScript và production build đạt. Detector Impeccable trên các tệp UI vừa sửa trả `[]`.
- Browser smoke bổ sung gửi trùng, đồng bộ hồ sơ từ thiết bị khác, giữ bản tên đang sửa, liên kết lỗi mật khẩu, mở phim bằng bàn phím và sao chép thủ công khi clipboard bị chặn. Toàn bộ tám nhóm luồng và các kiểm thử bổ sung đã đạt.
- `ui-consistency-audit.json` ghi 147 lượt đo tại các chiều rộng từ 320 đến 1920px, không phát hiện tràn ngang, vùng nhấn dưới 44px hoặc ô nhập dưới 16px trong các phần tử được đo.
- Đã xem ảnh hồ sơ và bảng chi phí trên mobile. Trạng thái sao chép thủ công được kiểm tra bằng focus, vùng chọn, giá trị, cỡ ô nhập và vùng nhấn; không coi ảnh bảng chi phí là ảnh của trạng thái clipboard bị chặn.

Các giới hạn và mục Taste chưa đạt ở báo cáo trước vẫn được giữ nguyên. Kiểm thử dùng Chrome và API fixture; chưa xác nhận luồng production, bàn phím mềm hoặc FPS trên điện thoại thật.
