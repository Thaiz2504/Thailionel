# Thiết kế Chốt Kèo

Đợt hoàn thiện chuyển động mới nhất: [Hành trình bốn bước và chính sách ngắt hiệu ứng](docs/motion-polish-2026-12-26.md).

Đợt thống nhất giao diện tiếp theo: [Sáu nhóm hướng dẫn, token nút và trạng thái truy cập](docs/six-skills-polish-2026-12-26.md).

Đợt hoàn thiện thao tác: [Bộ lọc dùng chung, trạng thái đã lưu và focus bàn phím](docs/filter-experience-polish.md).

Đợt hoàn thiện khả năng phục hồi: [Giữ bản nhập khi cập nhật dữ liệu thất bại](docs/resilient-refresh-2026-12-27.md).

Đợt hoàn thiện tài khoản và chia sẻ: [Đồng bộ hồ sơ, sao chép dự phòng và thao tác bàn phím](docs/account-sharing-polish-2026-12-27.md).

Ứng dụng lên lịch du lịch nhóm. Người tổ chức tạo kèo; bạn bè mở link để chọn ngày, bình chọn và chia chi phí. Không phải trang bán tour hay trang giới thiệu một khách sạn.

## Bản sắc cần giữ

- Xanh biển `#0369a1`, xanh trời `#59c7e6`, mực navy `#193247`; trắng cho biểu mẫu, cát nhạt cho phần hướng dẫn. Màu trạng thái có ý nghĩa riêng.
- Ảnh biển và điểm đến có sẵn trong `public/images`, không thêm lời chứng thực, số khách hàng hay đánh giá giả. Giá ý tưởng luôn là dự trù, không phải báo giá.
- Giọng tiếng Việt thân thiện, dùng từ quen thuộc của nhóm bạn. Tiêu đề chính phải nói được sản phẩm làm gì. Nút gọi tên hành động.
- Giữ đèn ở từng ô mật khẩu, độc lập giữa các ô: desktop soi theo con trỏ theo video người dùng; cảm ứng, bàn phím và giảm chuyển động dùng xem/ẩn trực tiếp.

## Phối hợp sáu bộ hướng dẫn và nguồn giao diện

| Bộ                                                              | Trách nhiệm                                                                                 | Tránh                                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Taste (`design-taste-frontend`)                                 | Bố cục, thứ bậc chữ, ảnh, tương phản, căn lề và kiểm tra trình duyệt.                       | Thay toàn bộ ứng dụng bằng starter; áp quy tắc chiều cao trang giới thiệu lên danh sách và biểu mẫu. |
| Emil (`emil-design-eng`, `improve-animations`, `mobile-native`) | Phản hồi nhấn, tốc độ, thao tác bàn phím, cảm ứng, ngắt hiệu ứng.                           | Thêm hiệu ứng cho thao tác thường xuyên hoặc thêm thư viện chuyển động thứ hai.                      |
| GSAP                                                            | Timeline, Flip, ScrollTrigger, ScrollTo, DrawSVG và tia đèn; ref, scope, cleanup cho React. | Hai bộ điều khiển cùng ghi `transform` vào một phần tử.                                              |
| Impeccable                                                      | Kiểm tra cả luồng tác vụ, trạng thái tải/lỗi/rỗng, khả năng truy cập và giao diện đã dựng.  | Thay bản sắc hiện có trong một đợt hoàn thiện chi tiết.                                              |
| Unslop                                                          | Giảm chi tiết cạnh tranh, thống nhất nhịp chữ và khoảng cách; ưu tiên nội dung thật.        | Áp một mẫu dashboard mới hoặc bỏ cảnh biển, đèn mật khẩu đã được chọn.                               |
| ThreeUI Community                                               | Nguồn Modern Toggle và Lumen CTA đã điều chỉnh cho CSS/HTML hiện có.                        | Thêm Three.js hoặc WebGL chỉ để dùng công tắc và nút.                                                |

ThreeUI là nguồn thành phần có giấy phép trong `docs/THREEUI-LICENSE.txt`, không phải một `SKILL.md` được cài riêng. Unslop của Damir Sokolovsky (@heydamir), giấy phép CC BY 4.0; hướng dẫn tại `.agents/skills/unslop/SKILL.md`.

Skill được cài trong `.agents/skills`; chúng là hướng dẫn và công cụ phát triển, không phải dependency mà khách truy cập phải tải. Runtime vẫn là Next.js/React và GSAP.

### Hướng hoàn thiện ngày 26/12/2026

- Sản phẩm: nhóm bạn chọn ngày, bình chọn, chuẩn bị chuyến đi và đối chiếu chi phí.
- Tính cách: gần gũi, rõ ràng, bình tĩnh.
- Bối cảnh: giấy trắng, mực navy, ảnh biển có sẵn; giữ Manrope và màu hành động đã chọn.
- Điểm nhấn: ảnh biển ở trạng thái truy cập; cảnh ngày/đêm và đèn mật khẩu ở tài khoản.
- Dấu hiệu riêng: mũi tên cùng một nét SVG ở đầu trang và chân trang; trạng thái thật của từng kèo dẫn dắt thao tác.

Trang ứng dụng dùng chế độ Operate: tiêu đề 600, thứ bậc bằng cỡ chữ và khoảng cách. Trang khám phá và cảnh đăng nhập giữ kiểu chữ riêng. ResourceState dùng CSS Module để cách ly bố cục tải/lỗi; skeleton tĩnh không nhấp nháy và không mô phỏng số liệu. GSAP tiếp tục quản lý các chuyển động hiện có, không thêm timeline chờ tải dữ liệu.

Khi gặp lỗi tải ban đầu, có thông báo và nút Thử lại. Lỗi làm mới vẫn được thông báo trong trang. Các màn hình cần đăng nhập giữ đúng đường dẫn đích, kể cả `/account/password` và thẻ chi phí `?tab=chi-phi`. Trường nhập chỉ tô viền lỗi native sau tương tác (`:user-invalid`), giữ hướng dẫn xác thực của trình duyệt và focus rõ trong chế độ tương phản cao.

## Quy tắc khi sửa giao diện

- Nội dung chính 16px trở lên. Nhãn và ghi chú không dưới 13px. Ô nhập/chọn trên cảm ứng ít nhất 16px để tránh iOS tự phóng to; không khóa pinch zoom.
- Nút điều khiển ít nhất 44px. Safe area đi cùng `viewport-fit=cover`; Android dùng `interactive-widget=resizes-content`. Website dùng một giao diện sáng, nên theme-color trắng khớp header.
- Trang chủ tự sở hữu đúng một `main`, các phần khám phá nằm trực tiếp bên trong. `PageContent` cung cấp `main` cho các trang ứng dụng khác, giữ đích skip link `#main-content` và tránh lồng hai main.
- Biểu mẫu tìm ý tưởng có phần riêng bên dưới hero; ảnh biển không kéo dài theo biểu mẫu trên điện thoại. Thanh công cụ cuối màn hình có nền đặc và khoảng trống riêng, không dùng hai nút nổi che chữ; ẩn thanh khi đang nhập hoặc mở hộp phim.
- Focus phải rõ và xuất hiện ngay. Không chuyển focus nếu người dùng đã ngắt cuộn.
- Nhấn dùng scale nhẹ 120ms; hover chỉ dịch chuyển khi có chuột chính xác và hỗ trợ hover. Tắt chuyển động bỏ các chuyển động trang trí.
- Bộ lọc dùng Flip 240ms trên desktop, nhẹ hơn trên cảm ứng. Thao tác bàn phím đổi nội dung ngay, không chờ Flip hoặc cuộn tự động.
- Hộp phim có thể đóng trong lúc đang mở; tween đóng tiếp từ giá trị hiện tại. Escape, dừng video, phục hồi cuộn và trả focus phải hoạt động cả khi đổi chế độ giảm chuyển động.
- Chỉ GSAP điều khiển hero và bố cục thẻ. CSS dùng cho phản hồi nút, ảnh hover và focus; không thêm lại keyframe mở đầu trùng với GSAP.
- Bảng so sánh trên điện thoại giữ nhãn hàng cố định và cho đọc trọn một cột ý tưởng. Nút trước/sau căn theo cột, có tên truy cập và vô hiệu hóa ở biên; vuốt tự nhiên vẫn hoạt động. Cuộn GSAP ngắn và ngắt được, bàn phím/giảm chuyển động đổi ngay; không tự chuyển focus khi cuộn ngang.
- Menu di động đóng khi chuyển trang, bấm ngoài hoặc nhấn Escape. Escape trả focus về nút mở; bấm ngoài không giành focus khỏi phần người dùng vừa chọn.
- Video nền chỉ tải sau khi người dùng bấm phát; ảnh biển luôn có sẵn. Video tự dừng khi ra khỏi vùng nhìn thấy, ẩn tab, mở phim hoặc bấm dừng hiệu ứng.
- Thanh tiến trình cuộn chỉ cập nhật transform của chính nó qua một frame đã lên lịch. Không ghi biến CSS kế thừa lên `html` mỗi lần cuộn và không re-render chỉ để di chuyển thanh.
- Làm mới dữ liệu không phát lại animation cho nội dung cũ. Số tiền, số thành viên và trạng thái phải là dữ liệu thật, không dùng bộ đếm trang trí.
- Lỗi cập nhật tạm thời giữ nguyên biểu mẫu đang gắn trên trang, bản nhập và bộ lọc. RefreshNotice nói rõ dữ liệu đã cũ và cung cấp nút cập nhật lại ngay cạnh thông báo. Không dùng spinner quay liên tục hoặc animation bố cục cho trạng thái này.
- Khi đường dẫn tài nguyên đổi, không hiển thị dữ liệu của đường dẫn trước. Phản hồi 401/403/404 bỏ dữ liệu đã lưu của tài nguyên đó; lỗi mạng/5xx cho phép đọc dữ liệu trước đó. Phần chi phí và thao tác nghiệp vụ trong phòng kèo chờ cập nhật thành công trước khi ghi tiếp.
- Cập nhật hồ sơ theo từng trường: dữ liệu mới thay giá trị chưa sửa; tên hoặc ảnh đang chỉnh được giữ lại. Mốc đã lưu phải theo dữ liệu mới để nút lưu phản ánh đúng thay đổi.
- Khi clipboard bị chặn, đưa focus đến ô có nhãn và chọn sẵn nội dung để sao chép thủ công. Chỉ báo đã sao chép sau khi Promise clipboard hoàn thành; không dùng biểu tượng thành công cho hướng dẫn dự phòng.
- Mở và đóng hộp phim bằng bàn phím không chạy chuyển động không gian; vẫn dừng video, khôi phục cuộn và trả focus qua cơ chế cleanup chung.
- Đèn mật khẩu trên desktop chỉ soi phần chữ nằm trong chùm sáng hữu hạn hướng theo con trỏ; input gốc vẫn là password. Chuột chĩa lên/xuống hoặc ra khỏi cửa sổ phải che lại chữ. Cảm ứng, bàn phím và giảm chuyển động dùng xem/ẩn trực tiếp; lớp chữ rõ không được đọc lặp bởi trình đọc màn hình.
- Khung dùng chung tối đa 88rem; đăng nhập tối đa 80rem với tranh núi và biển bên trái, dưới 62rem thu tranh thành dải ngang trên biểu mẫu. Trang xác thực không giữ khoảng trống cho thanh công cụ đã ẩn; ô nhập tối thiểu 52px, đèn 44px và cỡ chữ 16px trên cảm ứng.

## Điều chỉnh Taste cho ứng dụng hiện có

Người dùng yêu cầu giữ phong cách biển, hiệu ứng đèn, GSAP và các chức năng. Vì vậy không nhập toàn bộ `assets/system.css`/`motion.js`, không đổi ứng dụng sang static export, không thay màu bằng bảng ngẫu nhiên, không thêm WebGL. Các quy ước `.wrap`, dealt moments và một/hai màn hình mỗi section của Taste được ghi nhận như khác biệt với starter, không coi việc chưa đạt chúng là đã đạt toàn bộ Taste.

Thứ tự kiểm tra: build/TypeScript → Chrome với API fixture cho luồng chức năng → kiểm tra Taste và ảnh chụp desktop/mobile. Các cảnh báo còn lại phải ghi rõ; không sửa script hay ẩn nội dung để vượt kiểm tra. Giả lập điện thoại không xác nhận được bàn phím mềm, cảm giác chạm và vùng khuyết trên thiết bị thật.

Nguồn: [Emil](https://github.com/emilkowalski/skills), [Taste](https://github.com/Leonxlnx/taste-skill), [GSAP](https://github.com/greensock/gsap-skills). Giấy phép hai bộ mới: `.agents/skills/EMIL-LICENSE.txt`, `.agents/skills/TASTE-LICENSE.txt`.

## Đợt thống nhất giao diện 12/12/2026

- Taste: một khung đọc tối đa 80rem, lề 24px trên máy tính và 18px trên điện thoại; nhịp phần nội dung 80/48px. Dải kết trang xanh navy có nội dung cùng lề với thanh điều hướng, phần khám phá và footer.
- Emil: nút chính/phụ chung góc 12px, chiều cao và cỡ chữ; nút phụ nền xanh nhạt, nút trên ảnh giữ nền navy đủ tương phản. Chỉ phản hồi hover với chuột chính xác; bàn phím và chế độ giảm chuyển động giữ phản hồi tức thì.
- GSAP: tiếp tục sở hữu reveal/parallax trong HomeMotion; khung đọc và dải nền không thêm transform hay một hệ chuyển động cạnh tranh. Khung ảnh cắt cố định và cơ chế soi mật khẩu được giữ nguyên.
- Khoảng cách dùng chiều cao nội dung tự nhiên thay vì ép mọi phần cao đúng một màn hình, để form và câu trả lời dài vẫn đọc đủ trên điện thoại. Checker Taste có thể tiếp tục báo quy ước nhịp màn hình và starter; không ẩn hoặc waiver các báo cáo đó.

## Bổ sung bộ lọc và hình ảnh biển

- Lối tắt lọc là button với aria-pressed/aria-controls, không dùng liên kết về chính section. GSAP ScrollTo đưa kết quả vào vùng đọc, dùng lại chính sách ngắt và giảm chuyển động hiện có.
- Hero giữ nút tạo kèo, xem phim và điều khiển video; chỉ dẫn cuộn là nội dung tĩnh để giảm hành động cạnh tranh. Không ẩn một chức năng khỏi checker.
- Nút video dùng cùng nền xanh nhạt với hệ nút phụ, kể cả chế độ chuyển động nhẹ. Màu nền không thuộc trách nhiệm của lớp motion; chỉ lớp thiết kế quyết định màu.
- Biểu mẫu báo kết quả trong role=status. Chú thích nội dung chính 16px; hỏi đáp giữ details native, không trì hoãn việc đọc câu trả lời bằng animation.
- Ảnh biển có sẵn thay biểu tượng hỏi đáp và vé giả ở phần kết. Khung có aspect-ratio, ảnh lazy mặc định và sizes phù hợp; GSAP chỉ reveal section, không thêm hiệu ứng cuộn trên điện thoại.

## Kèo của tôi — 13/12/2026

- Taste: tóm tắt tổng số/đang lên kế hoạch/đã chốt lấy từ dữ liệu thật; trạng thái chưa có kèo có ảnh biển và hành động tạo kèo. Cột danh sách và biểu mẫu có cùng mép trên, xuống một cột dưới 992px; bộ lọc xếp dọc trên màn hình dưới 512px.
- Emil: tìm không dấu, sắp xếp ngày/tên ổn định, phản hồi ngay với bàn phím. Nút tạo nhanh đưa focus đến tên kèo và giữ nguyên ý tưởng đã chọn; cuộn có thể ngắt. Không tự sửa ngày, tạo dữ liệu hoặc thay cấu hình Gmail.
- GSAP: Flip 220ms chỉ sau khi người dùng đổi bộ lọc/sắp xếp, giới hạn các dòng trong vùng nhìn thấy. Điện thoại dùng hiệu ứng nhẹ 140ms; gõ tìm kiếm, bàn phím và giảm chuyển động không chờ tween. AppMotion không còn animate từng trip-link, tránh trùng lớp chuyển động; useGSAP dọn khi đổi bộ lọc hoặc unmount.
- Biến revision gồm query/trạng thái/sắp xếp và ID kết quả để không giữ yêu cầu animation cũ khi một bộ lọc cho cùng danh sách. Làm mới dữ liệu không phát lại hiệu ứng danh sách.

## Chi tiết kèo — 13/12/2026

- Taste: đầu trang dùng ảnh biển trang trí, tên kèo thật, ngày, vai trò và trạng thái. Ảnh không đại diện cho điểm đến đã chốt; không thêm thông tin điểm đến hoặc chỉ số giả. Tổng quan/chi phí dùng chung lề, khoảng cách và tỷ lệ chữ.
- Emil: thanh Tổng quan/Chi phí nằm trực tiếp trong trip-room để bám khi cuộn suốt trang; vùng nhấn ít nhất 44px. Lối tắt theo quyền đưa focus đến đúng mục, giữ nội dung biểu mẫu. Dưới 992px, cột chính và phụ xếp dọc; ô nhập 16px và số tiền tách dòng trên điện thoại nhỏ.
- GSAP: lối tắt dùng usePageScroll có thể ngắt, bàn phím/giảm chuyển động cập nhật ngay. Gạch chân chỉ tween khi đổi tab ở cùng bề rộng; đổi kích thước hủy tween cũ và căn ngay. Không thêm animation lặp hoặc tween chồng lên các biểu mẫu.
- Bình chọn giữ checkbox native và tô nền phương án đã chọn. Chi phí có tiêu đề riêng, hướng dẫn và trạng thái chưa có khoản chi. Đèn mật khẩu và cấu hình Gmail không thay đổi.

## Bình chọn và khoản chi — 13/12/2026

- Taste: thẻ phương án có thứ tự, điểm đến, lịch, dự trù/người, mức phù hợp và kết quả. Thanh kết quả lấy số người đã bình chọn làm mẫu số, không lấy tổng số lựa chọn vì một người có thể chọn nhiều phương án. Phiếu đã lưu được phân biệt với bản nhập chưa gửi.
- Emil: checkbox native, lựa chọn không đi xóa các phương án đang chọn trước khi lưu. Bộ lọc khoản chi có sắp xếp ngày/số tiền, kết hợp tìm không dấu và lọc người trả; CSV xuất đúng danh sách/thứ tự đang xem. Giữ nguyên cách chia, số dư và xác nhận hai phía.
- GSAP: dùng chung useListMotion cho danh sách kèo/khoản chi; chỉ chuyển động sau yêu cầu sắp xếp/lọc bằng con trỏ, dừng khi mở trình sửa. Thanh kết quả cập nhật bằng transform theo dữ liệu thật, không có bộ đếm giả; bàn phím và giảm chuyển động không chờ tween.
- Điện thoại nhỏ xếp thông tin/bộ lọc một cột và nút Lưu phiếu toàn chiều rộng. Khoản cần người dùng xác nhận có nền cát, số dư được nhận có nền biển nhạt; nhãn trạng thái vẫn là nguồn ý nghĩa chính.

## Lời mời và khôi phục truy cập — 13/12/2026

- Taste: dùng chung JourneyAccess với ảnh biển trang trí và vùng biểu mẫu trắng; desktop hai cột, điện thoại một cột với dải ảnh ngắn. Tên kèo/ngày lấy từ API, không thêm số thành viên hoặc điểm đến giả.
- Emil: nói rõ không cần tạo tài khoản để tham gia bằng lời mời; phần đồng ý chia sẻ thông tin không được chọn sẵn. Tên trùng giữ bản nhập và focus lại ô tên. Link đóng, không hợp lệ và thiếu mã khôi phục có hướng dẫn và lối về trang chủ.
- GSAP: ảnh chỉ zoom nhẹ một lần trên desktop, có scope/cleanup và dừng khi giảm chuyển động. Biểu mẫu có thể dùng ngay; hiệu ứng ảnh không sở hữu transform của panel/AppMotion hoặc chạy lại khi tải dữ liệu.
- Khôi phục truy cập là hồ sơ thành viên trong kèo, không phải đặt lại mật khẩu tài khoản. Giữ thao tác xác nhận chủ động, xóa fragment khỏi URL và không tự dùng mã một lần khi chỉ mở trang. Giữ nguyên referrer-policy, noindex, phân quyền và API.

## Quản lý, dữ liệu và màn hình trạng thái — 13/12/2026

- Taste: trang 404, lỗi tải nội dung và hoàn tất xử lý dữ liệu dùng StatusCard với ảnh biển, một tiêu đề rõ và hành động quay về/thử lại. Trang dữ liệu có nhãn/giá trị xếp dọc trên điện thoại, các thao tác trạng thái tách khỏi biểu mẫu đổi tên/gia hạn.
- Emil: mở xác nhận dữ liệu đưa focus vào ô XOA có mô tả tác động cho trình đọc màn hình; quay lại trả focus về nút mở. Xác nhận quản lý kèo focus vào nhóm nội dung, không vào nút thực hiện. Khi nút cũ bị tháo khỏi DOM, tìm lại nút theo loại thao tác để trả focus đúng.
- GSAP: tiếp tục dùng AppMotion/Notice cho lớp giới thiệu và phản hồi hiện có. Không thêm tween làm chậm việc đọc lỗi hoặc thay đổi điều kiện của nút xóa/đóng/hủy. Tương tác bàn phím và trạng thái giảm chuyển động giữ phản hồi tức thì.
- Error boundary theo Next.js đang cài dùng retry để tải lại nội dung; không hiển thị error.message/digest. Trang không tìm thấy giữ HTTP 404/noindex. Không tự thực hiện hành động khi mở màn hình xác nhận, không đổi API hoặc phân quyền.

## Rà soát giao diện ngày 14/12/2026

- Các trang ứng dụng dùng nút cao tối thiểu 48 px, ô nhập văn bản cao tối thiểu 52 px. Đèn mật khẩu và lưới ngày giữ kích thước riêng. Trang xác nhận email dùng ảnh bờ biển và nút quay lại cùng chiều rộng với nút chính.
- Khi focus đi vào một khối đang xuất hiện, AppMotion chỉ hoàn tất chuyển động của chính nó trên các phần tử cha. Các hiệu ứng khác tiếp tục quản lý biến đổi riêng.
- Sau khi build, chạy npm run test:browser để tạo .next/browser-artifacts/ui-consistency-audit.json. Kiểm tra tràn ngang, kích thước nút, liên kết dạng nút và summary trong main (44 × 44 px), chữ trong ô nhập, select và textarea (16 px). Dùng Chrome với API giả lập. Không đo liên kết văn bản, ô đánh dấu hoặc kích thước thực trên thiết bị vật lý.

## Cảnh ngày và đêm trên trang tài khoản

- Đăng nhập và đăng ký dùng chung cảnh SVG. Nút đóng về trang chủ. Liên kết dưới biểu mẫu chuyển chế độ và giữ đích đến sau khi xác thực.
- Ánh sáng đổi theo trạng thái đèn của các ô mật khẩu. Khi đèn cuối cùng tắt, cảnh trở về ban ngày. Trên thiết bị giảm chuyển động, chuyển trạng thái tức thì.
- Giữ nền toàn màn hình bên ngoài phần tử dịch chuyển lúc mở trang để tránh nền nhảy kích thước.

## Cài đặt giao diện và nút về đầu trang

- Máy tính mở cài đặt từ biểu tượng thanh trượt cạnh Kèo của tôi. Điện thoại dùng mục Cài đặt giao diện trong menu điều hướng. Cả hai dùng chung công tắc Hiệu ứng chuyển động.
- Mặc định bật, tự giảm hiệu ứng theo thiết bị và mạng. Ưu tiên giảm chuyển động của hệ điều hành và giữ lựa chọn riêng của người dùng khi thiết bị trở về chế độ bình thường.
- Không dành dải trắng cố định ở đáy màn hình. Nút tròn 46 px báo tiến độ cuộn ở góc phải, tránh vùng an toàn và ẩn khi nhập liệu, mở menu hoặc mở hộp thoại.

## Thao tác trên cửa sổ hẹp

- Đèn nhận cách kích hoạt theo chuột, cảm ứng hoặc bàn phím. Chuột vẫn điều chỉnh góc trên màn hình hẹp, kể cả khi rê theo chiều dọc ngay tại nút. Tắt hiệu ứng hoặc giảm chuyển động giữ cách xem trực tiếp.
- Khi đổi chế độ đăng nhập và đăng ký, email được giữ trong bộ nhớ của bố cục tài khoản. Mật khẩu chỉ thuộc biểu mẫu hiện hành và bị xóa khi đổi chế độ.
- Menu di động nằm dưới đầu trang, phủ lên nội dung, tự cuộn nếu thiếu chiều cao. Chuyển động chỉ chạy một lần khi mở, không phát lại khi bật công tắc.
