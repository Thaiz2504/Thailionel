# Bình chọn và quản lý chi phí — 13/12/2026

Phạm vi là giao diện bình chọn, danh sách khoản chi và trạng thái số dư/chuyển tiền trong kèo. Không đổi API nghiệp vụ, cách phân bổ tiền, phân quyền, đèn mật khẩu hoặc cấu hình Gmail đang tạm hoãn.

## Bình chọn

- Tách rõ thứ tự phương án, điểm đến, ngày đi, dự trù/người và đối chiếu với dữ liệu đã lưu của người dùng.
- Thông báo phiếu đã lưu riêng với lựa chọn chưa gửi; vẫn phải bấm Lưu phiếu. Chọn không đi được phương án nào xóa lựa chọn đang nhập, không tự gửi phiếu.
- Mỗi phương án có thanh kết quả từ số phiếu thật khi API cho xem tally. Mẫu số là số người đã bình chọn: 2/2 là 100%, 1/2 là 50%, dù tổng lựa chọn bằng 3. Không suy đoán số phiếu khi API không cung cấp kết quả.
- Thanh có nhãn/giá trị cho trình đọc màn hình; GSAP chỉ tween transform khi tỷ lệ đổi. Không chạy bộ đếm trang trí hoặc trì hoãn thao tác bàn phím/giảm chuyển động.

## Chi phí

- Thêm sắp xếp theo ngày tăng/giảm hoặc số tiền tăng/giảm; mặc định giữ thứ tự nguồn. Giữ thứ tự khi cùng ngày/số tiền và không sửa dữ liệu nguồn.
- Kết hợp với tìm không dấu, lọc người trả và CSV đúng các khoản/thứ tự đang xem. Bộ lọc và sắp xếp vẫn khóa khi đang sửa/thêm khoản chi.
- Thẻ khoản chi có khoảng cách rõ và viền khi đang sửa/xóa. Trạng thái chưa có kết quả có lối bỏ bộ lọc.
- Số dư được nhận dùng nền biển nhạt; khoản cần xác nhận dùng nền cát. Nhãn, số tiền và quyền thao tác vẫn lấy từ dữ liệu thật.
- useListMotion dùng chung với danh sách kèo: Flip ngắn trên desktop, hiệu ứng nhẹ trên điện thoại, không chạy khi gõ tìm kiếm hoặc dùng bàn phím/giảm chuyển động. Mở trình sửa dọn tween đang chạy.

## Xác minh và giới hạn

Build/TypeScript và 122 ca unit đạt. Ca mới kiểm tra thứ tự ngày qua năm mới, số tiền đến 1 tỷ đồng, thứ tự ổn định, không sửa nguồn, tổng tiền và CSV. Chrome dùng API fixture để kiểm tra chọn/không chọn phiếu, phiếu đã lưu, mẫu số kết quả nhiều lựa chọn, tìm/lọc/sắp xếp khoản chi bằng bàn phím và kích thước 320/390/768/1024/1440/1920px, cùng các nhóm chức năng hiện có.

Ảnh kiểm tra: `.next/browser-artifacts/poll-votes-390.png`, `poll-votes-1440.png`, `expenses-sorted-390.png`, `expenses-sorted-1440.png`. Ảnh dùng dữ liệu fixture, không phải chuyến đi thật trên Neon production.

Chưa kiểm tra trên điện thoại thật hoặc chạy lại toàn bộ checker Taste; không tuyên bố đạt toàn bộ các quy tắc starter Taste. Không gửi email thật hay sửa tài khoản/dữ liệu thật trong đợt này.
