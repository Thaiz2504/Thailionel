# Hoàn thiện trải nghiệm lọc và trạng thái rỗng

Đợt này hoàn thiện thao tác trên ba màn hình hiện có: khám phá ý tưởng, danh sách kèo và khoản chi. Giữ nhận diện biển, hệ nút, dữ liệu và quy tắc nghiệp vụ hiện hành.

## Thay đổi

- `FilterSummary` dùng chung hiển thị từng lựa chọn đang áp dụng và cho gỡ riêng. Không cần mở lại các bộ lọc đang thu gọn để nhận ra điều kiện còn hiệu lực.
- Trang khám phá hiển thị từ khóa, gu, số ngày, dự trù, thứ tự và chế độ chỉ xem ý tưởng đã lưu. Ô tìm kiếm, biểu mẫu phía trên và kết quả được cập nhật đồng bộ khi bỏ một điều kiện.
- Danh sách kèo hiển thị từ khóa, trạng thái và thứ tự đang chọn. Bỏ trạng thái giữ từ khóa và thứ tự; nút Đặt lại giữ hành vi xóa toàn bộ lựa chọn của trang này.
- Khoản chi hiển thị từ khóa và người trả. Bỏ người trả giữ từ khóa và thứ tự; xóa toàn bộ bộ lọc vẫn giữ thứ tự sắp xếp khoản chi theo quy ước hiện có. Nút bị khóa khi đang gửi hoặc mở trình sửa.
- Danh sách đã lưu phân biệt chưa có mục lưu với không có mục khớp bộ lọc. Hành động Xem tất cả ý tưởng đã lưu bỏ các điều kiện khác và giữ chế độ Đã lưu.
- Khi dùng bàn phím, gỡ nhãn đưa focus đến nhãn kế tiếp hoặc ô tìm kiếm khi hết nhãn. Khôi phục kết quả từ trạng thái rỗng đưa focus đến thông tin kết quả. Không tự cuộn trang để làm việc này.
- Nhãn điều kiện không bị cắt mất nội dung. Từ khóa dài được xuống dòng trên màn hình nhỏ. Thông tin điều kiện không lặp lại trong dòng đếm kết quả.

## Áp dụng sáu nhóm hướng dẫn

| Nhóm | Áp dụng |
| --- | --- |
| Taste | Dùng cùng màu, cỡ chữ và lề của vùng tác vụ; vùng nhấn tối thiểu 44px; giữ bố cục co giãn thay vì thêm chiều cao cố định. |
| Emil | Thao tác gỡ lọc phản hồi ngay, focus không rơi về body, hover chỉ dành cho thiết bị hỗ trợ. |
| GSAP | Dùng lại capture/Flip có scope và cleanup của danh sách hiện có; không thêm timeline cho nhãn hoặc trì hoãn thao tác bàn phím. |
| Impeccable | Kiểm tra trạng thái có dữ liệu, không có kết quả, chưa lưu, lọc không khớp và lúc điều khiển bị khóa. |
| Unslop | Bỏ thông tin lặp ở dòng kết quả, dùng chung nguồn nhãn sắp xếp và một thành phần thay cho ba cách hiển thị khác nhau. |
| ThreeUI Community | Dùng tiếp hệ nút và token đã tích hợp; giữ chính sách nhấn, focus, giảm chuyển động và forced colors. Không thêm thư viện runtime. |

ThreeUI là nguồn thành phần đã tích hợp, không phải một skill độc lập. Nguồn và giấy phép giữ tại [THREEUI-LICENSE.txt](THREEUI-LICENSE.txt). Unslop: Damir Sokolovsky (@heydamir), CC BY 4.0.

## Kiểm chứng

Browser smoke bổ sung các ca gỡ từng điều kiện, giữ điều kiện khác, trả focus sau khi gỡ nhãn cuối, giữ danh sách đã lưu, từ khóa dài ở 320px, gỡ trạng thái kèo và giữ từ khóa/thứ tự khoản chi khi bỏ người trả. Các ca nghiệp vụ cũ vẫn được chạy cùng kịch bản.

Kết quả bản cuối: production build, TypeScript, ESLint và kiểm tra định dạng đều đạt. Browser smoke qua toàn bộ các luồng hiện có và các ca bộ lọc mới. Báo cáo `ui-consistency-audit.json` có 132 lượt đo, không có finding về tràn ngang, vùng nhấn dưới 44px hoặc trường nhập dưới 16px trong các phần tử được đo. Kết quả không đại diện cho mọi phần tử hoặc thiết bị vật lý.

Đã xem [ảnh từ khóa dài ở 320px](../.next/browser-artifacts/filters-home-320.png) và [ảnh bộ lọc khoản chi](../.next/browser-artifacts/filters-expenses.png). Ảnh khoản chi được chụp đúng vùng fieldset, thể hiện đồng thời từ khóa, người trả, thứ tự và hai nhãn có thể gỡ; không dùng ảnh đầu trang làm bằng chứng cho bộ lọc. Detector Impeccable đã trả danh sách rỗng trong lượt rà soát của đợt này.

Các kiểm thử dùng Chrome và API fixture, không ghi vào dữ liệu production. Chưa nghiệm thu trên điện thoại vật lý hoặc trình đọc màn hình. Báo cáo Taste 70 mục mở ở đợt trước vẫn là báo cáo lịch sử; không gọi kết quả kiểm tra thành phần lần này là đạt toàn bộ Taste hoặc hoàn tất mọi điều kiện phát hành.
