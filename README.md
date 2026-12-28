# Chốt Kèo — mã nguồn

Web chốt kèo đi chơi nhóm: người tổ chức đăng nhập bằng email, bạn bè vào bằng liên kết mời (không cần tài khoản), cả nhóm khai ngày rảnh, bình chọn điểm đến, chốt phương án. Tài liệu thiết kế (PRD, DFD, Use Case, Activity, đặc tả chi tiết) là nguồn sự thật: **mã nguồn đi theo tài liệu, không ngược lại**.
Bản xuất của tài liệu nằm ở `docs/design/` (`chot-keo-thiet-ke.pdf`, `.docx`; 6 tab: PRD và quy tắc, Use Case, Đặc tả Use Case, Activity, DFD và dữ liệu, Kiểm soát code). Đây là **bản chụp**: tài liệu gốc trên Claude Docs mới là bản được sửa; khi đổi thiết kế, sửa gốc rồi xuất lại bản chụp.

[Lộ trình 8 giai đoạn](docs/roadmap.md) · [Quy trình phát hành Neon](docs/production.md)

## Trạng thái

| Phần                                               | Trạng thái                                                                                                                                                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend R1 (UC-01…11, 15…18)                       | Có API, kiểm thử đơn vị, ràng buộc DB và kiểm thử tích hợp                                                                                                                                                |
| Giao diện R1                                       | Đăng nhập, danh sách và tạo kèo, tham gia qua link, lịch rảnh, bình chọn, chốt và xác nhận tham gia; quản lý link mời, khôi phục phiên, điều chỉnh, đóng và hủy kèo; gỡ thành viên và xóa dữ liệu cá nhân |
| Kiểm thử khói trên Next.js                         | Có kịch bản cho các trang và API chính với PostgreSQL và dịch vụ xác thực giả lập                                                                                                                         |
| CI GitHub Actions                                  | Chạy format, kiểm tra skill, lint, TypeScript, unit, PostgreSQL, integration, build, smoke, Chrome và các trình duyệt engine. [Xem các lượt chạy](https://github.com/Thaiz2504/Thailionel/actions).       |
| R2 (UC-12…14: khoản chi, số dư, ghi nhận trả tiền) | Tab **Chi phí**, API và ca kiểm thử tích hợp. Dùng các bảng trong migration `0001_init.sql`.                                                                                                              |
| Cấu hình hiện hành                                 | Neon PostgreSQL và Better Auth. [Kiểm tra trước khi triển khai](docs/production.md)                                                                                                                       |

## Chạy nhanh

Dùng Node 22.18+ thuộc nhánh 22 hoặc Node 24.11 trở lên. Chạy `npm ci` rồi `npm run dev` nếu đã có `.env.local`. Không ghi đè cấu hình đang dùng.

Phạm vi skill, plugin và quy tắc chuyển động: [GSAP trong Chốt Kèo](docs/GSAP.md).

Cách phối hợp Taste, Emil và GSAP, cùng bản sắc biển cần giữ: [DESIGN.md](DESIGN.md).

Video nền chỉ tải khi bấm phát. Đo cục bộ sau tối ưu: tải desktop giảm từ 4473,7 xuống 697,1 KiB; xem [báo cáo kiểm tra và giới hạn](docs/skill-integration-review.md).

Các sửa lỗi vùng chạm 320px, thanh công cụ, biểu mẫu tìm ý tưởng và cấu trúc nội dung: [kiểm tra mobile/Taste](docs/mobile-taste-audit.md).

Bảng so sánh có nút chuyển từng cột và nhãn cố định trên điện thoại; menu hỗ trợ đóng bằng Escape, bấm ngoài và rời focus: [nâng cấp tương tác](docs/interaction-upgrade.md).

Nút lọc có trạng thái chọn, biểu mẫu báo số kết quả, ảnh biển trong phần hỏi đáp/kết trang và kiểm tra tương phản nút video: [đối chiếu giao diện và bộ lọc](docs/coastal-controls-audit.md).

**Chuyển động xuyên suốt ứng dụng:** template dùng `AppMotion` cho chuyển trang ngoài trang chủ; các panel, thẻ kèo và biểu mẫu chi phí mới xuất hiện chỉ được làm nhẹ một lần khi đang trong vùng nhìn thấy. Tự cập nhật dữ liệu không phát lại hiệu ứng trên các phần tử cũ. Tab Tổng quan/Chi phí có gạch chân GSAP dùng transform, tính lại khi đổi kích thước và giữ gạch chân CSS khi tắt chuyển động. Thông báo `Notice` dùng chung hiện ngắn gọn, vẫn đưa nội dung/role cho công cụ hỗ trợ ngay khi kết quả có sẵn; số tiền không dùng hiệu ứng đếm số. Tắt hiệu ứng hoặc đổi bố cục dọn animation mà không đặt lại biểu mẫu. Trang chủ và đèn giữ bộ điều khiển riêng để tránh chồng timeline.

**Tối ưu cảm ứng:** tự chọn hiệu ứng nhẹ khi màn hình rộng tối đa 768px, con trỏ chính là cảm ứng hoặc kết nối báo tiết kiệm dữ liệu/2G. Thẻ chỉ dùng fade/dịch chuyển ngắn cho phần đang gần màn hình, không đo Flip trên điện thoại; vé gợi ý không phóng ảnh hay tạo mảnh màu; parallax chỉ dành cho màn hình lớn có chuột. Đèn vẫn bật/tắt được trên cảm ứng, còn tia bám chuột chỉ chạy ở chế độ đầy đủ. Menu di động có chuyển động ngắn và tự đóng khi chuyển sang bố cục máy tính. Nút hiệu ứng 44px, có tên truy cập và chừa vùng an toàn đáy màn hình. Chế độ giảm chuyển động của hệ điều hành vẫn được ưu tiên hơn tất cả hiệu ứng.

Các hiệu ứng tương tác trang chủ tiếp tục dùng GSAP: **Flip** giữ chuyển động giữa vị trí cũ/mới khi lọc, sắp xếp hoặc mở thêm thẻ; vé gợi ý dùng timeline ngắn cho nội dung, ảnh và các mảnh màu biển; khung phim có chuyển động mở/đóng, vẫn hỗ trợ Escape, trả focus về nút mở và dừng video khi đóng. Chuyển chế độ giảm chuyển động giữa lúc chạy cũng dọn tween và giữ nội dung đọc được. Hiệu ứng đèn và bảng màu xanh biển hiện có được giữ nguyên.

**Chuyển động GSAP:** đã cài bộ [skill chính thức của GreenSock](https://github.com/greensock/gsap-skills) vào `.agents/skills/gsap-*` cùng thư viện `gsap` và `@gsap/react`. Đèn ở từng ô mật khẩu dùng `quickTo` để làm mượt tia sáng; bật để hiện nội dung ô đó và tắt để che lại; trang chủ dùng timeline cho phần mở đầu và ScrollTrigger cho các phần hiện khi cuộn, ảnh biển và ảnh hành trình. Parallax chỉ chạy trên màn hình rộng; chế độ giảm chuyển động và nút **Dừng hiệu ứng** gỡ chuyển động GSAP và hiện đầy đủ nội dung. Các hook có phạm vi phần tử và dọn timeline/ScrollTrigger khi rời trang. Khi danh sách ý tưởng, bảng so sánh hoặc nội dung mở rộng đổi chiều cao, vị trí cuộn được tính lại có trì hoãn để tránh tính liên tục.

**Đăng nhập/đăng ký** dùng email và mật khẩu, có nhập lại mật khẩu khi đăng ký, hiện/ẩn mật khẩu và **Quên mật khẩu**. Khôi phục mật khẩu và **Dùng mã email** chỉ xuất hiện khi đã cấu hình gửi thư. Giữ bố cục hai cột và hiệu ứng đèn soi mật khẩu: bật để xem ký tự đã nhập, tắt để che lại; mỗi ô có đèn riêng, tự che khi gửi biểu mẫu hoặc chuyển sang tab khác; điện thoại dùng bố cục một cột. Better Auth xử lý thông tin xác thực trên PostgreSQL; mật khẩu không lưu trong bảng nghiệp vụ hoặc localStorage/sessionStorage. Tài khoản cũ chỉ dùng mã email có thể chọn **Quên mật khẩu** để đặt mật khẩu lần đầu. Xác nhận email/khôi phục giữ đích `next` nội bộ, để tiếp tục đúng kèo hoặc ý tưởng đã chọn.

**Hành trang của bạn** xuất hiện khi chuyến đi đã chốt và bạn chưa rút khỏi chuyến đi. Danh sách chuẩn bị cá nhân hỗ trợ đánh dấu hoàn thành, thêm/xóa việc (tối đa 30 việc, mỗi việc 120 ký tự), bổ sung đồ đi biển, đặt lại có xác nhận và tải tệp `.txt`. Dữ liệu lưu bằng `sessionStorage`, tách theo kèo, thành viên và phương án chốt; không đồng bộ với người khác hoặc thiết bị khác. Đóng phiên có thể làm mất bản lưu, nên có thể tải tệp để giữ lại. Lưu trữ bị chặn thì danh sách vẫn dùng được trên trang hiện tại và có thông báo. Bản lưu được dọn cùng nháp khi đăng xuất/xóa tài khoản hoặc xóa hồ sơ tương ứng. Không hiển thị mục chuẩn bị khi kèo đóng/hủy hoặc bạn đã rút; tệp đã tải không tự cập nhật theo kế hoạch.

**Việc của bạn** trong phòng kèo tổng hợp các nhắc việc phù hợp với trạng thái và quyền: kiểm tra lịch rảnh, chuẩn bị phương án, bỏ phiếu, chốt kèo, xác nhận tham gia và đọc thông báo khôi phục. Người đã bỏ phiếu (kể cả chọn không đi được) hoặc đã xác nhận/rút không bị nhắc gửi lại. Không nhắc thao tác kế hoạch sau khi đóng/hủy hoặc hết hạn. Nếu lịch rảnh trống, chỉ mô tả là chưa đánh dấu ngày; không suy luận người dùng chưa khai lịch. Không suy luận số phiếu khi kết quả đang bị ẩn. Nhắc việc nằm trong web, chưa gửi email hay push.

Phòng kèo hiển thị thời hạn theo giờ server ở lần tải gần nhất, đánh dấu khi còn tối đa một giờ hoặc đã hết hạn. Các mục nhắc đưa đến đúng phần thao tác. Chỉ người tổ chức có quyền phù hợp mới được nhắc mở/chốt bình chọn; không có phiếu hợp lệ thì hướng dẫn xem phương án thay vì thúc giục chốt.

**Chi phí của bạn** tổng hợp số dư, số tiền/khoản cần bạn xác nhận và số tiền/khoản bạn đã báo chuyển đang chờ người nhận. Khoản chờ chưa làm thay đổi số dư. Danh sách chờ mặc định lọc khoản liên quan đến bạn, có thể chọn **Cần tôi xác nhận** hoặc **Tất cả**. Lịch sử hỗ trợ lọc theo trạng thái và khoản liên quan đến bạn; các bộ lọc được giữ khi làm mới dữ liệu. Xác nhận tiền tiếp tục qua kiểm tra quyền của API, không thực hiện thanh toán trong ứng dụng.

Mở rộng UC-12: khoản chi hỗ trợ **Chia đều** (mặc định, giữ quy tắc chia đồng dư theo thứ tự vào nhóm) hoặc **Số tiền riêng**. Người dùng chọn người chịu rồi nhập số nguyên VND cho từng người, từ 0 đến 1 tỷ đồng; tổng phải đúng bằng số tiền khoản chi. Danh sách phần chia phải khớp đúng danh sách người chịu, không trùng người hoặc thêm người ngoài kèo. Quyền tạo/sửa, phiên bản, thời điểm và bảo vệ số dư của hồ sơ ngừng hoạt động giữ theo UC-12 hiện có. Các phần chia được lưu trong `expense_shares`, không thêm migration.

API UC-12 giữ `participantIds` và hỗ trợ thêm trường tùy chọn `shares: [{ memberId, shareVnd }]`; bỏ trường này để chia đều. Thứ tự người chịu/phần chia không làm đổi ý nghĩa khóa chống gửi trùng. Khi sửa, khoản chi có phần chia khớp quy tắc chia đều được nhận diện là chia đều; các khoản khác mở ở chế độ số tiền riêng, giữ nguyên các số tiền đã lưu. Giao diện cho xem trước phần chia và chỉ gửi khi tổng khớp. Nháp lưu cả chế độ và số tiền riêng; CSV/số dư dùng đúng các phần chia đã lưu.

Các mở rộng UC-06/UC-12 được đặc tả cục bộ trong README và API. Bản chụp thiết kế trong `docs/design/` và tài liệu gốc trên Claude Docs chưa được đồng bộ với các mở rộng này.

Mở rộng UC-06: tổng quan của người tổ chức có tối đa 30 hoạt động gần nhất trong chính kèo đó, xếp mới nhất trước (phân định bằng mã nhật ký khi cùng thời điểm). Chỉ trả mã hoạt động, thời gian, tên hiển thị hiện tại của người thực hiện; không trả metadata, email, token, ngân sách hay lựa chọn phiếu. Tổng quan thành viên thường không có trường hoạt động. Không thêm thao tác ghi hoặc bảng dữ liệu.

**Tự cập nhật** ở tổng quan và tab chi phí kiểm tra dữ liệu mỗi 15 giây, có nút bật/tắt. Khi tab ẩn, mất mạng, đang gửi yêu cầu hoặc biểu mẫu có thay đổi chưa lưu, ứng dụng tạm dừng cập nhật định kỳ. Khi quay lại tab hoặc có mạng, ứng dụng kiểm tra lại nếu không có nội dung đang sửa. Đây là cập nhật định kỳ, chưa phải kết nối thời gian thực.

**Lưu nháp** hỗ trợ lịch rảnh/ngân sách, biểu mẫu mở bình chọn (kể cả phương án thứ ba) và thêm/sửa khoản chi. Bản nháp nằm trong `sessionStorage` của phiên trình duyệt, tách theo kèo, hồ sơ và biểu mẫu; người dùng chủ động bấm **Khôi phục bản nháp** rồi kiểm tra trước khi gửi. Bản hỏng, sai phiên bản hoặc quá 24 giờ không được khôi phục. Xóa bản lưu không xóa nội dung đang nhập. Trình duyệt có thể cảnh báo khi tải lại/đóng trang còn thay đổi chưa gửi; chuyển trang trong ứng dụng vẫn có thể mở lại biểu mẫu để khôi phục các loại nháp được hỗ trợ. Nếu lưu trữ bị chặn, biểu mẫu vẫn dùng được và báo rõ không lưu nháp.

Bản nháp được dọn sau khi gửi thành công. Khoản chi khôi phục giữ khóa chống gửi trùng theo nội dung, giúp thử lại cùng nội dung sau tải lại mà không đổi khóa. Xóa hồ sơ dọn nháp của đúng hồ sơ trong kèo; đăng xuất/xóa tài khoản dọn các nháp của phiên trình duyệt hiện tại. Nháp không chứa cookie, email đăng nhập hoặc token mời/khôi phục. Chúng không được đồng bộ sang thiết bị khác.

Phòng kèo có banner ảnh, thống kê thành viên/ngày rảnh, tiến trình lấy lịch → bình chọn → chốt → đóng và hướng dẫn bước tiếp theo theo trạng thái, quyền hiện tại. Các nút đưa đến đúng biểu mẫu trong trang; kèo đã hủy hiển thị tiến trình đã dừng. Số người đã xác nhận và số người khai lịch dựa trên dữ liệu đã lưu, không tính lựa chọn chưa gửi.

**Lịch rảnh của cả nhóm** tổng hợp số người rảnh từng ngày, gợi ý tối đa ba ngày nổi bật và hỗ trợ lọc cuối tuần/sắp xếp theo ngày hoặc số người. Khung dài hiển thị 14 ngày trước, có thể mở rộng. Các ngày được đếm riêng, không suy diễn cùng một nhóm người có thể đi xuyên suốt nhiều ngày; dữ liệu cập nhật sau khi lưu hoặc làm mới phòng.

Phương án đã chốt có **Sao chép tóm tắt** (có ô sao chép thủ công khi clipboard bị chặn) và **Tải lịch chuyến đi**. Tệp `.ics` là sự kiện cả ngày theo [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545), gồm đủ ngày đầu/cuối, xử lý tiếng Việt và ghi chú nhiều dòng. Tóm tắt/tệp lịch không tự thêm ngân sách cá nhân, danh sách thành viên hay link truy cập; chỉ dùng thông tin phương án hiện tại. Kèo đã hủy không cho xuất kế hoạch còn hiệu lực; kèo đã đóng vẫn có thể tải để xem lại. Tệp tải về là bản chụp, không tự đồng bộ với ứng dụng lịch.

Tab **Chi phí** có **Xuất kết quả CSV** cho đúng các khoản đang lọc, gồm ngày chi, mô tả, người trả, số tiền VND và phần chia. Tệp có dấu tiếng Việt, thoát dấu nháy/xuống dòng và ngăn ô do người dùng nhập bị hiểu thành công thức. CSV không bao gồm các khoản chuyển tiền; chỉ xuất dữ liệu đã lưu, khóa xuất khi đang chỉnh sửa hoặc tải lại.

Trong phần **Bình chọn phương án**, mỗi phương án đối chiếu với lịch rảnh và ngân sách đã lưu của chính người đang xem: số ngày trùng lịch, danh sách ngày chưa đánh dấu rảnh và số tiền vượt/thấp hơn ngân sách. Nếu chưa có lịch hoặc ngân sách, giao diện nhắc riêng phần thiếu. Đây là thông tin hỗ trợ lựa chọn, không giới hạn quyền bình chọn. Số phương án đang chọn chỉ được ghi nhận khi bấm **Lưu phiếu**.
Trang chủ có video phong cảnh 14 giây (không âm thanh), khung phim điều khiển bằng bàn phím và mục “vé đi trốn” theo mood. Hiệu ứng chiều sâu theo cuộn có nút tạm dừng chung; tôn trọng giảm chuyển động và tiết kiệm dữ liệu. Trên điện thoại, video nền chỉ tải khi bấm phát.

Trang chủ có bộ lọc ý tưởng theo gu, số ngày và mức dự trù; lưu ý tưởng trên trình duyệt, chọn ngẫu hứng và chuyển ý tưởng vào biểu mẫu tạo kèo. Xem [ghi chú giao diện khám phá](docs/UX-discovery.md). Danh sách gợi ý là nội dung mẫu, không phải giá tour hay dịch vụ đặt chỗ.

Trang **Kèo của tôi** hỗ trợ tìm theo tên có dấu hoặc không dấu. Trên điện thoại, nhấn **Lọc** để chọn trạng thái và thứ tự. Khi đóng bộ lọc, các lựa chọn vẫn được giữ. **Đặt lại** xóa từ khóa, trạng thái và thứ tự sắp xếp. Biểu tượng **Làm mới danh sách** tải lại dữ liệu và giữ các lựa chọn.

Trong phòng kèo, phần **Lịch rảnh** hiển thị thứ trong tuần và số ngày đã chọn, hỗ trợ **Chọn tất cả**, **Chỉ cuối tuần** (thứ Bảy, Chủ Nhật) và **Bỏ chọn tất cả**. Chọn nhanh thay toàn bộ lựa chọn hiện tại trong khung ngày của kèo; chỉ ghi dữ liệu khi bấm **Lưu lịch rảnh**. Biểu mẫu khóa chỉnh sửa trong lúc lưu.

**Tìm ngày đi chung** nằm trong mục **Mở bình chọn** của người tổ chức khi kèo đang lấy lịch rảnh. Chọn thời lượng từ 1 đến 7 ngày trong khung kèo và phương án cần điền. Hệ thống gợi ý tối đa 3 lịch còn hiệu lực tính từ hôm nay theo giờ Việt Nam, xếp theo số người rảnh trọn chuyến rồi theo ngày bắt đầu. Người bị loại hoặc đã ẩn danh không được tính. Gợi ý chỉ trả số lượng, không trả lịch cá nhân. Nút **Dùng lịch** cập nhật hai trường ngày trong bản nháp. Người tổ chức vẫn cần kiểm tra và bấm **Mở bình chọn** để gửi.

Tab **Chi phí** hiển thị tổng chi của nhóm, hỗ trợ tìm khoản chi theo mô tả có dấu hoặc không dấu và kết hợp lọc theo người trả (kể cả hồ sơ cũ có khoản chi). Kết quả hiển thị số khoản và tổng tiền tương ứng; **Xóa bộ lọc khoản chi** đưa về toàn bộ danh sách. Làm mới chi phí giữ bộ lọc đang chọn. Bộ lọc khóa khi đang thêm, sửa, xác nhận xóa hoặc tải dữ liệu để tránh làm mất biểu mẫu đang nhập. Tổng chi là tổng các khoản chi, không trừ các lần trả tiền giữa thành viên.

```bash
npm ci
cp .env.example .env.local     # điền các biến, xem file
npm run dev                    # http://localhost:3000
```

Cơ sở dữ liệu: chạy `supabase/migrations/*.sql` theo thứ tự trên PostgreSQL trống trên Neon. Migration `0004_neon_auth.sql` thêm bảng Better Auth, không sửa kèo hoặc dữ liệu hiện có.

Đã chuyển cấu hình cục bộ sang **Neon Free**, giữ UUID và hash mật khẩu Supabase cũ: [hướng dẫn và trạng thái chuyển dữ liệu](docs/neon-migration.md), [biên bản ngày 13/12/2026](docs/neon-cutover-2026-12-13.md). Chế độ Neon dùng Better Auth trong ứng dụng, hiện đăng ký mật khẩu dùng ngay không cần xác nhận email; các lựa chọn gửi email chỉ hiện khi đã cấu hình mail. Nguồn Supabase và backup được giữ lại.
Trên Windows PowerShell, thay lệnh `cp` bằng `Copy-Item .env.example .env.local` và dùng `npm.cmd` nếu PowerShell chặn `npm.ps1`. Chạy các kiểm thử DB, tích hợp và smoke từ Linux/WSL vì chúng dùng tập lệnh dựng PostgreSQL cho Linux.

### Kiểm tra trước khi phát hành

Trên máy đã cài các gói phụ thuộc và Chrome, chạy lệnh sau tại thư mục gốc. Trên PowerShell có thể dùng `npm.cmd run verify`.

```bash
npm run verify
```

Lệnh lần lượt kiểm tra định dạng, lock của skill, ESLint, kiểu TypeScript, kiểm thử đơn vị, build production và thao tác trên Chrome với dữ liệu mẫu. Quy trình dừng ở bước đầu tiên gặp lỗi. CI GitHub còn chạy kiểm tra PostgreSQL, tích hợp và smoke riêng. Nếu đang chạy `npm run start`, hãy khởi động lại máy chủ sau khi dựng để dùng đúng bản mới.

### Đọc báo cáo trình duyệt

Sau khi build, dùng `npm run test:engines -- chrome` hoặc thay `chrome` bằng `msedge`, `firefox`, `webkit`. Chrome và Edge dùng bản cài trên máy. Chuẩn bị hai trình duyệt còn lại bằng `npx --no-install playwright install firefox webkit`. Chạy lần lượt để giảm nhiễu khi đo. Mỗi báo cáo `.next/browser-artifacts/engine-*.json` ghi chỉ số trang chủ trong một phiên 390 × 844 có cảm ứng mô phỏng và giảm chuyển động. LCP, INP, FCP và TTFB tính bằng ms. CLS không có đơn vị. Chỉ số thiếu là chưa đo được. Component WebVitals phát sự kiện cục bộ, không gửi số liệu đến dịch vụ ngoài.

Máy chưa có PostgreSQL có thể chạy `npm run test:embedded` để áp dụng toàn bộ migration và kiểm tra ràng buộc trên PGlite. Bộ kiểm tra tích hợp nhiều kết nối vẫn cần PostgreSQL riêng. Xem [quy trình phát hành và cảnh báo](docs/production.md).

Sau mỗi lần quét, mở `.next/browser-artifacts/accessibility.json` để xem màn hình, chiều rộng và phần tử liên quan. Bộ kiểm tra quét trang chủ, bảng so sánh đã có lựa chọn, xác nhận email, đăng nhập, danh sách kèo, tổng quan kèo, chi phí và tài khoản. Nếu lượt chạy dừng sớm, báo cáo có thể chỉ chứa một phần các màn hình này.

- `violations` liệt kê lỗi khiến bước kiểm tra thất bại sau khi chạy các luồng thao tác.
- `incomplete` liệt kê những phần cần xem thủ công. Với `color-contrast`, kiểm tra chữ trên nền ảnh, màu chuyển và các trạng thái tương tác tại vị trí trong `targets`.
- `ui-consistency-audit.json` ghi nhận tràn ngang, kích thước vùng chạm và cỡ chữ ô nhập sau khi chạy hết các luồng.

Trong GitHub Actions, tải `browser-reports` từ lượt chạy tương ứng trong vòng 7 ngày. Chạy build mới có thể xóa báo cáo cục bộ. Trước khi phát hành, kiểm tra thêm bằng bàn phím và trình đọc màn hình.

Xem ảnh và báo cáo bố cục tại `.next/browser-artifacts/`. Tệp `ui-consistency-audit.json` cho biết kích thước màn hình, vùng nhấn dưới 44 × 44 px, cỡ chữ ô nhập dưới 16 px và hiện tượng tràn ngang. Đọc thêm [quy ước giao diện và nguồn thành phần](docs/impeccable-threeui.md).

Trên Linux, quy trình [CI](.github/workflows/ci.yml) còn chạy các bài kiểm tra cơ sở dữ liệu, tích hợp và smoke trên PostgreSQL tạm. Giữ các bài kiểm tra này khi thay đổi API hoặc cách lưu dữ liệu.

Lệnh: `npm test` (typecheck + unit + ràng buộc DB + tích hợp), `npm run build`, `npm run test:smoke` (cần đã build), `npm run test:browser` (cần đã build và có Chrome/Chromium), `npm run docs:api` (sinh lại `docs/API.md`).
Cần Node tương thích với package.json và PostgreSQL (gói `postgresql`, để test tự dựng cụm tạm; xem `tests/db/with-pg.sh`).

`test:browser` tự chạy Next production và Chrome headless trên cổng tạm. Đặt `CHROME_PATH` nếu trình duyệt không ở đường dẫn phổ biến. API fixture riêng kiểm tra giao diện đăng nhập/tạo kèo, lịch rảnh, quản lý link mời/khôi phục, bình chọn/chốt/xác nhận, khoản chi/chuyển tiền, đóng/hủy và xóa dữ liệu; không gọi Supabase hay cơ sở dữ liệu thật. Ảnh kiểm tra mobile được ghi vào `.next/browser-artifacts/room-mobile.png`. Đây là kiểm thử giao diện, không thay cho bộ DB/tích hợp/smoke thật.

Biểu mẫu tạo/tham gia kèo và mở bình chọn khóa khi đang gửi; các thao tác ghi chặn gửi trùng ngay trong cùng lượt xử lý. Ngày kết thúc kèo giới hạn 90 ngày tính cả ngày đầu; ngày kết thúc phương án không được trước ngày bắt đầu. Lỗi gửi giữ bản nhập để thử lại. API có giới hạn chờ 20 giây cho cả tải phản hồi và đọc nội dung; nếu hết thời gian, kiểm tra kết quả trước khi thử lại. Phòng kèo tự tải lại ở hạn bình chọn/xác nhận theo thời gian server. Người tổ chức có thể mở **Chi tiết phiếu của thành viên**; thành viên thường không nhận dữ liệu này. Người đã đăng nhập mở trang đăng nhập được chuyển tới đích `next` đã kiểm tra an toàn.

## Triển khai Neon

Xem [hướng dẫn phát hành](docs/production.md). Chạy `npm run check:release` trong môi trường đã nạp biến máy chủ.

<details>
<summary>Tham khảo hệ thống cũ dùng Supabase</summary>

Bộ test chỉ dùng Supabase giả viết theo hiểu biết của tôi về REST của GoTrue. Chưa có gì chứng minh nó khớp bản thật. Làm theo thứ tự:

1. Tạo project Supabase, chạy lần lượt ba migration `0001_init.sql`, `0002_rate_limits.sql` và `0003_maintenance.sql` trong SQL Editor, rồi điền `.env.local`. `SUPABASE_SECRET_KEY` chỉ ở server, không đặt tên `NEXT_PUBLIC_*`.
2. Authentication → URL Configuration: đặt **Site URL** là `APP_ORIGIN`. Ở môi trường chạy thử trên máy, thêm `http://127.0.0.1:3000/auth/callback**` vào **Redirect URLs** để nhận liên kết có tham số `next`.
3. Authentication → Email Templates → **Magic Link** và **Confirm signup**: dùng liên kết `{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=email` và thêm `<p>Mã xác nhận Chốt Kèo: <strong>{{ .Token }}</strong></p>` vào nội dung email. Nếu mẫu đã trỏ đúng `/auth/callback`, có thể giữ liên kết đó và chỉ thêm đoạn hiển thị mã. Chỉ email mới gửi có mã theo mẫu đã cập nhật.
4. Trong **Reset Password**, đặt liên kết `{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=recovery`. [Hướng dẫn mật khẩu của Supabase](https://supabase.com/docs/guides/auth/passwords). Bật Email provider và xác nhận email nếu muốn tài khoản mới xác nhận trước khi đăng nhập. Đăng ký bằng email/mật khẩu mới; mở email xác nhận hoặc nhập mã để nhận cookie `ck_at`/`ck_rt`. Sau đó thử đăng nhập bằng mật khẩu, quên mật khẩu và liên kết đặt lại đã hết hạn/đã dùng. Chưa kiểm chứng các luồng này bằng Supabase thật trong môi trường hiện tại.
5. `/auth/callback` chỉ mở trang xác nhận. Mã trong email cũng dùng được khi thư được đọc trên điện thoại còn Chốt Kèo đang chạy trên máy tính. Dùng cùng một trình duyệt cho bước xác nhận và truy cập kèo để nhận đúng cookie.
6. Nếu một cuộc gọi tới Supabase trả khác dự kiến, chỉnh trong `src/server/auth/supabase.ts` (một file duy nhất) và sửa `tests/unit/supabase.test.ts` cho khớp.

### Triển khai cũ dùng Supabase

1. Supabase: chạy 3 file migration; lấy `DATABASE_URL` ở dạng **Transaction pooler** (serverless mở nhiều kết nối ngắn); bật các cấu hình ở mục "Thử với Supabase thật".
2. Vercel: import repo, đặt đủ biến môi trường trong `.env.example`, `APP_ORIGIN` là địa chỉ chính thức (https, không `/` cuối). Đổi `APP_ORIGIN` khi đổi tên miền, nếu không mọi yêu cầu ghi bị 403.
3. Kiểm tra sau khi lên: `GET /api/health` trả `{ "ok": true }`.
4. **Bật dọn dữ liệu hết hạn**, nếu không `idempotency_keys`, phiên và link khôi phục hết hạn sẽ ở lại mãi. Trong SQL Editor của Supabase (bật extension `pg_cron` trước):
   ```sql
   select cron.schedule('chotkeo-purge', '17 * * * *', $$select purge_expired()$$);
   ```
   Hàm không đụng `audit_logs` và dữ liệu nghiệp vụ. Chạy tay: `select * from purge_expired();`.

</details>

## Cấu trúc

```
src/app/            Lớp bọc Next.js, KHÔNG chứa nghiệp vụ (trang, /api/[...path], /auth/callback)
src/lib/            Bộ gọi API cho giao diện (ApiError theo mã lỗi, khóa idempotency)
src/server/http/    Bảng route, handler (guard), cookie, giới hạn tần suất
src/server/application/  Mỗi use case một file (ucNN-*.ts): guard → khóa → chính sách → ghi → nhật ký
src/server/domain/  Quy tắc thuần (tiền, trạng thái kèo, ngày, văn bản), không chạm DB
src/server/repositories/  Truy cập DB
src/server/auth/    AuthService, Better Auth/Neon, bản Supabase cũ + safeNextPath
src/shared/schemas/ Schema zod dùng chung cho server và giao diện
supabase/migrations/  Schema PostgreSQL
tests/{unit,db,integration,smoke}   Xem mục Kiểm thử
docs/API.md         Sinh tự động từ bảng route
```

Mỗi thao tác ghi đi đúng một đường: guard → resolveActor → mở giao dịch → khóa dòng kèo (`SELECT … FOR UPDATE`) → đọc lại phiên/hồ sơ → chính sách → quy tắc miền → ghi → nhật ký (cùng giao dịch) → commit.

## Cách thêm một use case (thứ tự bắt buộc để khỏi lệch tài liệu)

1. Sửa PRD/BR rồi đặc tả Use Case trong tài liệu thiết kế (kèm Activity/DFD nếu luồng đổi). Chưa viết code khi tài liệu chưa đổi.
2. Nếu cần bảng/cột mới: thêm migration **mới** `supabase/migrations/000N_*.sql` (không sửa file cũ) và ràng buộc kiểm tra trong `tests/db/constraints.sql`.
3. Schema đầu vào: `src/shared/schemas/<tên>.ts` (zod `.strict()`).
4. Viết test trước trong `tests/integration/` (mỗi luồng chính, luồng thay thế, luồng lỗi, ca đồng thời nếu có ghi song song). Mẫu: `uc09-11.test.ts`.
5. Use case: `src/server/application/ucNN-*.ts`, theo đúng khuôn ở mục "Cấu trúc"; dùng `lockAndResolve`/`requireOrganizer` trong `common.ts`. Lỗi dùng mã trong `src/server/errors.ts`; thêm mã mới thì phải cập nhật danh mục trong tài liệu và `tests/unit/errors.test.ts`.
6. Thêm một dòng vào `ROUTES` trong `src/server/http/routes.ts`, rồi `npm run docs:api`.
7. `npm test`. Với thay đổi bảo mật hoặc đồng thời, tự phá thử vài chỗ (đảo điều kiện, bỏ khóa) để xem test có đỏ không: test không đỏ nghĩa là test chưa bảo vệ gì.

## Kết quả kiểm thử

Trên Windows, `npm run verify` kiểm tra format, skill lock, lint, TypeScript, **138 unit test**, build production và Chrome fixture; browser suite bao phủ **8 nhóm luồng, 147 kiểm tra bố cục và 8 lượt axe**. CI bổ sung kiểm tra PostgreSQL và integration. Harness Chrome đợi cổng DevTools hoàn chỉnh trước khi kết nối để tránh đọc tệp lúc Chrome còn đang ghi.

## Chưa xác minh trước khi phát hành

- Cần xác nhận lượt CI Ubuntu sau thay đổi readiness của Chrome DevTools trước khi coi cổng phát hành đã đạt.
- Chưa xác minh staging/production bằng tài khoản thử, nhà cung cấp email và miền triển khai thực tế.
- Các giả định về người dùng (tổ chức viên đăng nhập bằng email, thành viên không tài khoản, tối đa 30 người) chưa kiểm chứng với người thật.
- Xác minh số proxy tin cậy và thử chính sách CSP trên tên miền phát hành. Xem [hướng dẫn vận hành](docs/production.md).

## Quyết định khi code mà tài liệu thiết kế chưa nói rõ

Đã đưa vào tab 6 của tài liệu (mục "Quyết định khi code"). Bốn quyết định cần chủ dự án chốt: 7, 10, 20, 22 (22 đã có code tạm thời, chưa có trong đặc tả).

1. `trips.version` tăng mỗi khi kèo đổi trạng thái hoặc hạn (mở bầu, chốt), không tăng khi đổi link mời. UC-18 sẽ dựa vào đây.
2. Chốt: khi mọi phiếu đều là "không đi được" thì mọi phương án cùng 0 phiếu và cùng được coi là nhiều nhất (không đòi cờ NOT_TOP).
3. ERR_CONFIRM_REQUIRED của UC-10 trả `details.reasons` là toàn bộ lý do đang áp dụng (EARLY, NOT_TOP) và bản đếm phiếu hiện tại, để giao diện gửi lại đủ cờ một lần.
4. UC-08 trả `warnings: ["NO_AVAILABILITY"]` khi chưa ai khai ngày (luồng thay thế A1).
5. Thời điểm (hạn bầu, hạn xác nhận) bắt buộc là chuỗi ISO có múi giờ; chuỗi không có múi giờ bị từ chối.

6. UC-15/17: "còn số dư" nghĩa là số dư riêng của người đó khác 0 hoặc người đó dính khoản PENDING. UC-16 và xóa tài khoản dùng điều kiện toàn kèo (ai còn số dư khác 0 hoặc có PENDING).
7. UC-17: xóa tên khỏi nhật ký chỉ gỡ các khóa `displayName`, `name`, `email` trong `meta`; hiện không use case nào ghi tên vào nhật ký. Tên người tổ chức trong tên kèo do người dùng tự gõ nên không bị đụng tới.
8. UC-17 xóa tài khoản: phần cơ sở dữ liệu nằm trong một giao dịch, sau đó mới gọi `ctx.authAdmin.deleteUser`. Nếu bước này lỗi thì trả ERR_INTERNAL, dữ liệu vẫn đã ẩn danh, gọi lại được an toàn (đã có test).
9. UC-18 A3: hủy vòng bầu xóa mọi phiếu của kèo (lúc đó đều không hợp lệ vì đã bị chặn nếu còn phiếu hợp lệ).
10. Quan sát về BR-12: người tổ chức cũng chỉ thấy số phiếu sau khi chính họ bỏ phiếu (hoặc hết hạn, hoặc sau khi chốt), dù họ xem được ai chọn gì. Nếu muốn người tổ chức luôn thấy số phiếu thì cần đổi BR-12 trong tài liệu trước.

11. HTTP: thành công trả thẳng kết quả use case dạng JSON (POST /api/trips trả 201, còn lại 200); lỗi trả `{ error: { code, message, details?, requestId } }` kèm header `x-request-id`. Token phiên chỉ đi qua cookie, không bao giờ nằm trong thân phản hồi hay log.
12. HTTP: mọi yêu cầu đổi dữ liệu phải có `Origin` đúng bằng `APP_ORIGIN`; thiếu hoặc sai là 403 ERR_FORBIDDEN. Yêu cầu đọc (GET) không cần.
13. HTTP: thân quá 64 KB, JSON hỏng hoặc sai Content-Type đều trả 400 ERR_VALIDATION, vì danh mục 25 mã lỗi không có 413/415.
14. HTTP: giới hạn tần suất theo đề xuất của tài liệu (link mời 30/phút/IP, link khôi phục 10/phút/IP, ghi 60/phút/người; chưa đăng nhập thì tính theo IP). Bộ đếm là bảng `rate_limits` (cửa sổ cố định, khóa đã băm). Giới hạn gửi email đăng nhập (5/giờ) đã có hằng số nhưng chờ UC-01. IP lấy từ `x-forwarded-for`, chỉ đúng khi chạy sau proxy của nền tảng.
15. HTTP: cookie `HttpOnly; SameSite=Lax; Path=/; Max-Age=90 ngày` (thêm `Secure` khi `APP_ORIGIN` là https). Mỗi yêu cầu thành công dùng cookie của đúng kèo thì cookie được làm mới (phiên trượt).
16. Kèo không tồn tại và kèo có thật mà người gọi không thuộc về phải cho cùng kết quả: không có danh tính tổ chức → 401, có danh tính → 404.
17. UC-18 qua HTTP: `PATCH /api/trips/{id}` chọn thao tác theo trường gửi lên (`name`+`version`, `voteDeadline`, `confirmDeadline`); `DELETE .../poll` nhận `version` qua thân hoặc `?version=`.

18. UC-01: `GET /auth/callback?next=…&token_hash=…&type=email` chuyển về trang xác nhận mà chưa dùng liên kết. `POST /api/auth/email-verify` nhận `tokenHash` từ trang đó hoặc cặp `email` và `code` từ form đăng nhập. Thành công trả `redirectTo` đã qua `safeNextPath` và đặt cookie `ck_at` (access, theo `expires_in`) và `ck_rt` (refresh, 30 ngày).
19. UC-01: callback thiếu thông tin chuyển về `/login?error=ERR_AUTH_LINK`. Khi gửi xác nhận, nội dung sai hoặc hết hạn trả `ERR_AUTH_LINK`, quá giới hạn trả `ERR_RATE_LIMIT`, sự cố dịch vụ trả `ERR_INTERNAL`. Lỗi không cấp cookie. Giới hạn xác nhận là 30 lần/15 phút/IP và 8 lần/15 phút/địa chỉ email khi nhập mã.
20. UC-01: `POST /api/auth/email-link` luôn trả `{ sent: true }` dù email đã có tài khoản hay chưa. Giới hạn 5/giờ cho mỗi cặp email+IP và thêm trần 30/giờ cho mỗi IP (tài liệu chỉ nêu giới hạn thứ nhất; trần theo IP là bổ sung để một IP không gửi thư tới vô số địa chỉ).
21. Handler gửi cookie mới sau khi làm mới phiên thành công, kể cả khi yêu cầu vướng lỗi nghiệp vụ. Hai yêu cầu làm mới cùng token trong cùng tiến trình chia sẻ một lần gọi Supabase. Khi phiên không hợp lệ, API trả 401 và không xóa cookie để phản hồi muộn không xóa phiên mới.
22. Đăng xuất: đặc tả không có use case này nên tôi thêm `POST /api/auth/logout` (không cần đăng nhập, cần Origin đúng). Luôn xóa cookie `ck_at`/`ck_rt`; hủy phiên ở Supabase chỉ là cố gắng hết sức (lỗi bị nuốt). **Chưa có trong đặc tả UC-01**: cần chủ dự án chốt rồi bổ sung.
23. Luồng A1 của UC-01 ("đã đăng nhập mở trang đăng nhập") để giao diện xử lý: gọi `GET /api/trips`, 200 thì chuyển vào danh sách kèo.
24. Email được cắt khoảng trắng đầu/cuối trước khi kiểm tra rồi chuyển chữ thường (bàn phím điện thoại hay chèn khoảng trắng khi dán). Phát hiện bằng test.
25. `tests/db/with-pg.sh` tự dò phiên bản PostgreSQL cài sẵn và dùng `sudo` khi không phải root, để chạy được trên CI.
26. Migration `0003_maintenance.sql`: hàm `purge_expired()` xóa `idempotency_keys`, phiên và link khôi phục hết hạn hoặc bị thu hồi quá 7 ngày, `rate_limits` quá 1 ngày. Không đụng `audit_logs` và dữ liệu nghiệp vụ. Phải được lên lịch (xem Triển khai). Trước đây chỉ `rate_limits` tự dọn.
27. `GET /api/health` chỉ chạy `select 1`, không lộ thông tin.

## Quy ước

Mỗi thao tác ghi: guard → resolveActor → mở giao dịch → khóa dòng kèo → đọc lại phiên/hồ sơ → chính sách → quy tắc miền → ghi → nhật ký (cùng giao dịch) → commit.

## Biến môi trường

Xem `.env.example` (có chú thích từng biến).
