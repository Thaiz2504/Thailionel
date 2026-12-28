# Khám phá và cảm hứng chuyến đi

Nâng cấp giao diện theo yêu cầu ngày 08/12/2026. Tham khảo nhịp bố cục ảnh lớn, bộ lọc, thẻ khám phá và khối giới thiệu xen kẽ từ các ảnh Trip Haven người dùng cung cấp. Giữ thương hiệu violet/lime của Chốt Kèo và nghiệp vụ tổ chức chuyến đi nhóm.

- Trang chủ có banner ảnh, bộ lọc ý tưởng theo gu, số ngày và mức dự trù/người; kết quả là nội dung gợi ý cố định, không phải tour đặt mua hay báo giá thực tế.
- Có thể lưu/bỏ lưu ý tưởng trên trình duyệt. Chỉ lưu ID ý tưởng, không lưu dữ liệu tài khoản. Nếu lưu trữ bị chặn, vẫn dùng được trong lần mở trang và có thông báo.
- Nút tạo kèo từ ý tưởng chuyển tới `/trips?idea=<id>#create-trip`. Chỉ ID có trong danh mục được dùng để gợi ý tên. Chưa đăng nhập thì liên kết đăng nhập giữ nguyên đích này. Người dùng tự chọn ngày, xem và gửi biểu mẫu tạo kèo hiện có; không tự tạo dữ liệu.
- Nút chọn ngẫu nhiên lấy một ý tưởng trong kết quả đang lọc; không có kết quả thì đưa hướng dẫn xóa bộ lọc.
- Mặc định hiện ba ý tưởng nổi bật để giữ trang gọn; có thể mở thêm ba ý tưởng còn lại. Khi lọc, hiện đủ kết quả phù hợp. Chọn ngẫu hứng tự mở rộng danh sách nếu cần và chuyển tiêu điểm tới thẻ đã chọn.
- Bổ sung mục hỏi đáp, điều hướng di động, nút về đầu trang, tiến độ cuộn và chuyển cảnh khi đổi trang/xuất hiện khi cuộn. Tôn trọng `prefers-reduced-motion`; nội dung vẫn hiện khi JavaScript không hoạt động.
- Ảnh được phục vụ từ `public/images`, tối ưu qua Next Image. Nguồn ảnh Unsplash ghi trong `public/images/CREDITS.md`.

Không bổ sung API, thay đổi quy tắc nghiệp vụ hay schema DB.

## Video, chuyển động và bốc mood

- Banner có video phong cảnh ngắn, không âm thanh, có nút phát/tạm dừng. Tự phát chỉ trên màn hình lớn khi không bật giảm chuyển động hoặc tiết kiệm dữ liệu. Dừng khi ra khỏi khung nhìn, đổi tab hoặc mở phim; giữ lựa chọn tạm dừng của người dùng.
- Khối phim có ảnh bìa và mở trình phát trong hộp thoại khi người dùng chọn xem. Hỗ trợ điều khiển video gốc, Escape để đóng, trả tiêu điểm về nút mở và ngừng phát sau khi đóng. Không tải video hộp thoại trước khi mở.
- Hiệu ứng chiều sâu theo cuộn dùng vị trí cuộn gốc, không chặn cuộn chuột. Chuyển động trang trí có biên độ giới hạn; tắt khi giảm chuyển động. Có điều khiển chung để tạm dừng các hiệu ứng liên tục.
- Khối bốc mood là tương tác chọn một trong ba tấm thẻ để nhận một ý tưởng trong danh mục hiện có. Có thể đổi thẻ hoặc dùng kết quả để tạo kèo. Không thay đổi xác suất hoặc giả lập phần thưởng.
- Video được phục vụ từ `public/videos`, đã bỏ âm thanh và tối ưu; nguồn và giấy phép được ghi trong `CREDITS.md`.
