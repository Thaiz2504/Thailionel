# Chuyển Chốt Kèo sang Neon Free

## Trạng thái

**Đã sao chép dữ liệu thật và chuyển cấu hình cục bộ sang Neon Free ngày 13/12/2026.** Project `hidden-dream-76493967`, nhánh production `br-quiet-poetry-biq8negw`, vùng Singapore, PostgreSQL 17. Supabase nguồn được khôi phục và giữ nguyên để đối chiếu/rollback; không xóa dữ liệu nguồn. Chi tiết: [biên bản chuyển dữ liệu](neon-cutover-2026-12-13.md).

Theo yêu cầu người dùng, tạm tắt xác nhận email: đăng ký mật khẩu tạo phiên dùng ngay. Các phương thức gửi mã/link và khôi phục mật khẩu qua email được ẩn khi chưa cấu hình mail; mở URL quên mật khẩu cũng báo rõ chưa khả dụng. Sau này có thể bật lại bằng cấu hình, không cần thay giao diện.

Giao diện được căn lại cột ảnh biển, kiểm thử đèn mật khẩu và reset Neon; [đối chiếu Taste mới](neon-layout-audit.md) còn 38 FAIL / 32 WARN.

Không dùng Neon Managed Auth cho lượt chuyển này: tài liệu Neon hiện không hỗ trợ chuyển mật khẩu Supabase cũ. Better Auth tự chạy cho phép kiểm tra bcrypt cũ và giữ UUID, nên kèo vẫn thuộc đúng người tổ chức. Mật khẩu mới dùng scrypt, không bị cắt ở giới hạn 72 byte của bcrypt. Phiên đăng nhập Supabase cũ không chuyển; người tổ chức cần đăng nhập lại. Phiên khách và link mời được giữ bằng cách giữ dữ liệu và **INVITE_SECRET cũ**, cùng tên miền ứng dụng.

## Những phần giữ lại

- Mọi bảng public, ràng buộc, chỉ mục, lịch rảnh, phiếu bình chọn, khoản chi, chia tiền, thanh toán, audit và phiên khách được sao chép bằng pg_dump/pg_restore.
- Mã tài khoản, email, trạng thái xác nhận, ngày tạo/cập nhật, hash mật khẩu, tên/ảnh và metadata được nhập vào bảng Better Auth. Không đọc hoặc lưu mật khẩu dạng rõ.
- Ảnh/video nằm trong public của dự án, giao diện biển, GSAP và đèn mật khẩu giữ nguyên. Không phải viết lại trang web.
- Có thể giữ nguyên Supabase để quay lại trước khi phát sinh ghi mới ở Neon. Sau khi có dữ liệu mới ở Neon, phải đối chiếu/chuyển dữ liệu mới trước khi quay lại; không đổi URL ngược một cách mù quáng.

## Chuẩn bị kết nối

1. Mở lại Supabase bằng Resume project để lấy dữ liệu nguồn. Giữ tài khoản nguồn và bản sao lưu.
2. Kết nối Neon/Supabase với cuộc trò chuyện, hoặc tự cấu hình các biến trong tệp riêng trên máy. Tạo/chọn **Neon Free** và một database/branch trống; không bật Managed Auth/Data API cho hướng này.
3. Cài PostgreSQL client có pg_dump/pg_restore, phiên bản không thấp hơn máy chủ nguồn. Dùng endpoint direct của Neon cho công cụ chuyển, endpoint pooled cho web.
4. Sao chép .env.migration.example thành .env.migration.local; điền hai chuỗi PostgreSQL riêng tư. Không đưa khóa hoặc file dump lên Git/chat.
5. Email là tùy chọn cho đăng ký: AUTH_REQUIRE_EMAIL_VERIFICATION=0 cho phép đăng ký mật khẩu dùng ngay. Đã bổ sung đặt lại mật khẩu bằng mã 6 số qua Gmail SMTP; xem [cấu hình Gmail](gmail-password-recovery.md). Resend vẫn là lựa chọn thay thế. Chưa gửi email thật khi chưa điền cấu hình riêng.

## Kiểm tra trước khi ghi

```powershell
npm.cmd run migrate:neon
```

Mặc định chỉ kiểm tra: nguồn/đích khác nhau, đích Neon trống, bảng nguồn, số dòng/checksum, mã chủ kèo và tài khoản. Không tạo backup hoặc ghi vào đích trong dry-run. Dừng khi có email trùng, mã người dùng thiếu, tài khoản OAuth/phone/anonymous/bị khóa, hash không hỗ trợ, MFA hoặc tệp Supabase Storage chưa có kế hoạch chuyển. Không bỏ qua các trường hợp này để báo thành công.

## Sao chép và đối chiếu

Chạy thử trên branch Neon riêng trước. Với lượt cutover thật, đặt APP_MAINTENANCE=1 trên bản web nguồn rồi triển khai lại và chờ yêu cầu đang chạy hoàn tất. Cờ này trả 503 cho mọi API trước khi kết nối DB, kể cả GET có thể chạm phiên khách. Dừng các công cụ/tác vụ khác đang ghi trực tiếp vào Supabase; giữ dừng cho đến khi chuyển cấu hình và xác minh xong, tránh bỏ sót ghi sau snapshot. Đặt MIGRATION_WRITES_PAUSED=yes trong tệp riêng rồi chạy:

```powershell
npm.cmd run migrate:neon -- --apply
```

Công cụ giữ nguồn trong snapshot read-only, lưu public.dump và source-auth.dump trong .private-backups, khôi phục public bằng một giao dịch, tạo bảng auth bổ sung và giữ UUID khi nhập tài khoản. Đối chiếu checksum cùng số dòng của từng bảng và số tài khoản trước khi báo thành công. Sau đó mở snapshot nguồn mới để phát hiện ghi hoặc thay đổi tài khoản/lược đồ phát sinh trong lúc sao chép; nếu nguồn thay đổi sẽ dừng, không tạo dấu xác minh thành công. Bản thân công cụ không đổi .env.local hoặc triển khai; lượt chuyển ngày 13/12 đã đổi cấu hình riêng sau khi đối chiếu đạt. Thư mục backup chứa dữ liệu riêng tư/hash mật khẩu, đã gitignore; lưu thêm bản bảo mật ngoài máy trước cutover.

Nếu restore/import thất bại, nguồn vẫn giữ nguyên; đích có thể chứa bản sao public từ bước đã xong. Mặc định chọn một branch trống mới để chạy lại. Lượt chuyển này có bước public hoàn tất nhưng nhập auth chưa hoàn tất: đã dùng --resume-public, chỉ chấp nhận khi tập bảng và checksum đích khớp nguồn, chưa có bảng auth mới; không ghi đè public đã có. Bước auth và đối chiếu sau đó đạt. pg_dump/restore đã chạy thật, công cụ PostgreSQL 17.12 chính thức được kiểm tra SHA-256 trước dùng.

## Chuyển cấu hình sau khi staging đạt

Giữ APP_ORIGIN và INVITE_SECRET. Đặt DATABASE_URL sang **pooled Neon URL có sslmode=verify-full**, AUTH_PROVIDER=neon, BETTER_AUTH_SECRET mới ít nhất 32 ký tự ngẫu nhiên. Cấu hình hiện tại dùng AUTH_REQUIRE_EMAIL_VERIFICATION=0; chưa cần AUTH_EMAIL_API_KEY/AUTH_EMAIL_FROM. Không commit .env.local. Các biến SUPABASE_* cũ có thể giữ riêng để rollback; chế độ neon không gọi Supabase Auth.

Trên staging phải kiểm tra đăng nhập tài khoản cũ thấy đúng kèo; signup/xác nhận/OTP/link; reset thu hồi phiên cũ; link mời/khôi phục; khách đang có phiên; lịch rảnh/bình chọn; tổng tiền và số dư. Sau đó mới chuyển biến môi trường trên nơi triển khai, đặt APP_MAINTENANCE=0, triển khai lại và mở lại ghi. Không xóa Supabase ngay sau cutover.

## Kiểm tra đã thực hiện

- Production build và TypeScript đạt; script chuyển dữ liệu cũng nằm trong phạm vi typecheck.
- Toàn bộ 117 kiểm thử đạt. Ca Neon sử dụng PostgreSQL PGlite cô lập và Better Auth thật: đăng nhập bcrypt cũ giữ UUID; scrypt mới giữ đủ chuỗi Unicode; signup/OTP/magic link; link và mã một lần; reset thu hồi phiên cũ; logout, xóa tài khoản và cascade. Email được thu trong bộ nhớ, không gửi ra ngoài.
- Ca API kiểm tra CSRF, redirect an toàn, không lộ token/mật khẩu và xóa cookie sau reset. Ca chuyển dữ liệu kiểm tra các chốt sai đích, TLS, đích trùng nguồn, chưa dừng ghi và lỗi không in mật khẩu.
- Bảng xác thực bật RLS, không có policy công khai và thu hồi quyền PUBLIC. Kiểm thử với role khách được cấp SELECT/INSERT vẫn không đọc được tài khoản hoặc ghi tài khoản; kết nối owner phía server vẫn hoạt động.
- Chrome đạt khám phá + 8 nhóm luồng với API fixture, có thêm reset Neon: xóa token khỏi URL, chặn mật khẩu nhập lại không khớp, đèn hoạt động và gửi một lần rồi quay về đăng nhập.
- Chế độ bảo trì có kiểm thử chặn GET/POST/DELETE trước khi khởi tạo kết nối DB. Đã bật tạm thời ở cấu hình cục bộ trong lượt chuyển và tắt sau kích hoạt Neon; không đổi cờ trên dịch vụ hosting bên ngoài.
- pg_dump/pg_restore và đối chiếu Supabase/Neon thật đã đạt: 15 bảng khớp, 1 tài khoản giữ UUID/email/hash mật khẩu/metadata/trạng thái xác nhận. Thêm 126 kiểm thử tích hợp trên nhánh Neon riêng đều đạt; không ghi fixture vào nhánh production.
- Đăng ký/OTP/mật khẩu/phiên và đăng xuất trên Neon thật đạt với transport email thử; chế độ đăng ký không email cũng được kiểm tra trên nhánh riêng. Không gửi email giao dịch thật.
- Cấu hình cục bộ đã dùng Neon pooled với TLS, kiểm tra kết nối và API thật đạt. Chưa triển khai lên một nền tảng hosting bên ngoài, chưa đăng nhập thay chủ tài khoản và chưa kiểm tra hạn mức dài hạn.

## Tài liệu tham chiếu

- [Neon: chuyển PostgreSQL từ Supabase](https://neon.com/docs/import/migrate-from-supabase)
- [Neon Managed Auth: giới hạn chuyển mật khẩu](https://neon.com/docs/auth/migrate/from-supabase)
- [Better Auth: chuyển Supabase và hỗ trợ bcrypt](https://better-auth.com/docs/guides/supabase-migration-guide)
- [Resend: gửi email giao dịch](https://resend.com/docs/api-reference/emails/send-email)
