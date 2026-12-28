# Đóng góp cho Chốt Kèo

Cảm ơn bạn đã dành thời gian cải thiện Chốt Kèo. Hãy mô tả thay đổi bằng tiếng Việt hoặc tiếng Anh và giữ phạm vi pull request gọn để dễ xem xét.

## Bắt đầu

- Node.js 22.18 trở lên thuộc nhánh 22, hoặc 24.11 trở lên.
- Chạy `npm ci` để cài đúng phiên bản trong lockfile.
- Sao chép `.env.example` thành `.env.local` và chỉ điền thông tin dịch vụ thử nghiệm của bạn. Không đưa bí mật, dữ liệu người dùng hoặc bản sao cơ sở dữ liệu vào commit.
- Chạy `npm run dev` để mở ứng dụng cục bộ.

## Trước khi mở pull request

1. Mô tả vấn đề người dùng gặp và thay đổi dự kiến.
2. Thêm hoặc cập nhật kiểm thử cho hành vi thay đổi. Kiểm thử PostgreSQL cần dịch vụ cục bộ như mô tả trong `docs/production.md`.
3. Chạy `npm run verify` và ghi rõ lệnh nào chạy được, lệnh nào bị giới hạn bởi môi trường.
4. Với thay đổi giao diện, kiểm tra bàn phím, màn hình hẹp, trạng thái lỗi và chế độ giảm chuyển động. Thêm ảnh trước/sau khi hữu ích.
5. Với thay đổi dữ liệu hoặc triển khai, cập nhật tài liệu liên quan, nêu tác động và cách quay lui.

Không thêm dependency, đổi nhà cung cấp xác thực/cơ sở dữ liệu, hoặc thay runtime chuyển động nếu thay đổi không cần đến việc đó. Theo các quyết định sản phẩm trong `DESIGN.md` và hướng dẫn tác vụ trong `AGENTS.md`.

## Pull request

Điền mẫu pull request trong GitHub. Đánh dấu các phần không áp dụng và không khẳng định CI hoặc môi trường production đã kiểm tra nếu chưa có kết quả tương ứng.
