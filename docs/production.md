# Phát hành Chốt Kèo trên Neon

## Kiểm tra tại máy phát triển

- Dùng Node.js 22.18+ trong nhánh 22 hoặc từ 24.11. Cài bằng `npm ci`. Giữ nguyên tệp khóa npm.
- Tạo .env.local từ .env.example **chỉ khi chưa có tệp này**. Không chép bản sao lưu, tệp cấu hình thật hay bí mật vào Git.
- Chạy `npm run verify` với Chrome hoặc Edge. Bộ kiểm tra dùng dữ liệu mô phỏng cho trình duyệt. CI còn chạy kiểm thử tích hợp và smoke với PostgreSQL tạm.
- Chạy `npm run format:check` để kiểm tra định dạng. Lệnh `npm run format` ghi lại mã nguồn, kiểm thử và tập lệnh, nên xem diff trước khi commit.

## Máy chủ thử nghiệm và bản chính thức

1. Tách riêng cơ sở dữ liệu thử nghiệm. Dùng AUTH_PROVIDER=neon và DATABASE_URL có TLS. Chỉ khởi tạo đủ migration theo thứ tự với cơ sở dữ liệu mới. Với dữ liệu đang sử dụng, kiểm tra migration đã áp dụng, sao lưu và thử khôi phục trên nhánh riêng trước khi thay đổi.
2. Đặt APP_ORIGIN đúng tên miền HTTPS, không có dấu / cuối. Giữ nguyên INVITE_SECRET đã dùng và lưu BETTER_AUTH_SECRET riêng trong kho bí mật của máy chủ. Không dùng tiền tố NEXT_PUBLIC_ cho khóa.
3. TRUSTED_PROXY_HOPS mặc định là 0. Khi đó các yêu cầu chưa xác định IP dùng chung bộ đếm unknown. Chỉ đặt số lớn hơn 0 khi máy chủ buộc nhận lưu lượng qua đúng số proxy cố định ấy và proxy xử lý X-Forwarded-For đúng cách. Địa chỉ được đọc từ phải sang trái. Xác minh đường đi thực tế với nhà cung cấp trước khi đặt. [Giải thích của MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For).
4. Chạy `npm run check:release` khi các biến đã được nạp vào môi trường. Có thể kiểm tra cấu hình máy cá nhân bằng `node --env-file=.env.local --experimental-strip-types scripts/check-release.ts`. Kiểm tra tĩnh trả mã 1 khi có lỗi, không truy vấn cơ sở dữ liệu hoặc gửi mail. Địa chỉ localhost sẽ báo lỗi vì đây là kiểm tra cho bản công khai.
5. Nếu bật xác nhận email, kiểm tra hộp thư thử trước. Xem [hướng dẫn Gmail](gmail-password-recovery.md). Không bật xác minh khi chưa gửi được thư.
6. Kiểm tra /api/health, đăng nhập, liên kết mời, bình chọn và đối soát với tài khoản thử. Chính sách CSP đang cho phép script và style nội tuyến để tương thích với trang tĩnh Next.js. Nếu thay bằng nonce, cần đánh giá tác động đến cách dựng trang và bộ nhớ đệm.
7. Xác nhận lịch chạy định kỳ SELECT purge_expired() trên đúng môi trường. Thiết lập giám sát, báo lỗi, sao lưu và người phụ trách khôi phục. Không ghi token mời hoặc nội dung mật khẩu vào log.
8. Khi cần quay lui, dừng ghi bằng APP_MAINTENANCE=1, kiểm tra tương thích giữa bản ứng dụng cũ và schema hiện tại. Không ghi đè dữ liệu mới bằng bản sao cũ. Sau khi xác minh, đưa APP_MAINTENANCE về 0 rồi thử lại các luồng chính.

## Kiểm soát phát hành

Ghi lại mã commit và bản triển khai ổn định trước khi thay đổi. Chạy `npm run check:release` trong môi trường đã nạp cấu hình đích. Trên staging, chạy lại luồng đăng nhập, tạo kèo, mời bạn và đối soát bằng tài khoản thử. Nếu các luồng này lỗi hoặc số dư sai, dừng phát hành, bật bảo trì và chuyển về bản ổn định theo bước 8. Xác nhận bản đang phục vụ đúng commit sau khi chuyển.

Migration [0007](../supabase/migrations/0007_read_indexes.sql) thêm chỉ mục cho kèo theo người tổ chức và hoạt động gần nhất. Việc tạo chỉ mục thông thường có thể chặn ghi. Áp dụng trong khung bảo trì sau khi đo trên nhánh thử. So sánh EXPLAIN (ANALYZE, BUFFERS) của hai truy vấn đọc trong repositories/trips.ts và repositories/audit.ts với cùng tham số trước và sau. Bản ứng dụng cũ vẫn dùng được schema này. Khi quay lui ứng dụng có thể giữ hai chỉ mục. Chỉ cân nhắc gỡ chúng nếu đã xác nhận chi phí ghi và nguồn gốc từng chỉ mục.

## Theo dõi dịch vụ

Đặt biến GitHub Actions `CK_PUBLIC_ORIGIN` thành origin HTTPS của bản triển khai, không có dấu gạch chéo cuối. Workflow [health](../.github/workflows/health.yml) bỏ qua khi thiếu biến. Chạy thủ công một lần, kiểm tra lịch mỗi 15 phút và cấu hình thông báo thất bại của GitHub cho người trực. Phản hồi phải là HTTP 200 với `ok=true` trong 15 giây. Nếu lỗi, đối chiếu trạng thái bảo trì, bản vừa triển khai và kết nối PostgreSQL. Lịch có thể đánh thức Neon khi đang nghỉ.

Để biết API nào chậm hoặc lỗi nhiều, chuyển một cửa sổ log HTTP JSON dòng đơn (ví dụ 5 phút) vào đầu vào chuẩn của `npm run --silent ops:report`. Lệnh tính p50, p95 và p99 theo mẫu route, giữ số liệu của cả cửa sổ trong bộ nhớ. Đối chiếu số dòng bị bỏ qua với nguồn log trước khi diễn giải.

| Mã thoát | Xử lý |
| --- | --- |
| 0 | Chưa chạm ngưỡng trong mẫu đã nhận. |
| 1 | Không có mẫu hợp lệ hoặc lệnh lỗi. Kiểm tra nguồn log. |
| 2 | Có log mức alert hoặc một route có ít nhất 20 mẫu với tỷ lệ 5xx từ 5% hay p95 trên 2 giây. |

Đây là ngưỡng ban đầu. Khi có cảnh báo, đối chiếu cùng cửa sổ trước triển khai, tra request ID trong log gốc và kiểm tra dịch vụ phụ thuộc. Với lỗi bất biến sổ chi phí, dừng ghi và đối soát trước khi mở lại. Công cụ chỉ xuất báo cáo và mã thoát. Cần kết nối với nơi nhận log để chạy tự động.
