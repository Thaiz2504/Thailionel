# Skills kỹ thuật bổ sung cho Chốt Kèo

Các bộ trong ảnh có thể phối hợp, với vai trò riêng. Skills là hướng dẫn cho agent; chất lượng dự án vẫn phải được xác minh bằng thay đổi cụ thể, kiểm thử và quan sát giao diện.

## Các bộ đã có

| Nguồn | Vai trò trong dự án |
| --- | --- |
| [Impeccable](https://github.com/pbakaus/impeccable) | Quy trình chính cho hoàn thiện và kiểm tra UI. |
| [Taste](https://github.com/Leonxlnx/taste-skill) | Bố cục, thẩm mỹ và hình ảnh; giữ điều chỉnh dành cho ứng dụng đang hoạt động trong DESIGN.md. |
| [Unslop](https://github.com/heydamir/unslop) | Rà soát để đơn giản hóa chi tiết, chữ và khoảng cách; không chạy như một đợt thiết kế lại cạnh tranh với Impeccable. |
| [Emil](https://github.com/emilkowalski/skills) | Thao tác, chuyển động, cảm ứng, giảm chuyển động và khả năng ngắt hiệu ứng. |
| [GSAP](https://github.com/greensock/gsap-skills) | Cách triển khai chuyển động với runtime GSAP đã có. |
| [ThreeUI](https://github.com/MengTo/threeui) | Nguồn tham khảo component; các thành phần đã dùng có ghi nhận giấy phép trong docs/THREEUI-LICENSE.txt. |

Không cài lại các bộ hiện có hoặc nhập một starter mới thay ứng dụng. awesome-codex-skills là danh mục tra cứu; khi cần một skill cụ thể, kiểm tra nguồn gốc và cài đúng thư mục của skill đó.

## Mười hai skills mới đã cài

Các thư mục nằm trong `.agents/skills`. Phiên bản nguồn, đường dẫn, giấy phép, số tệp đối chiếu và SHA-256 của `SKILL.md` cho toàn bộ skill đang cài nằm trong [agent-skills.lock.json](agent-skills.lock.json). `npm run check:skills` xác nhận danh mục, frontmatter, hash và số tệp.

| Thư mục | Nguồn | Khi áp dụng |
| --- | --- | --- |
| react-best-practices | [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills) | Data fetching, bundle, render và hiệu năng React/Next.js. |
| composition-patterns | Vercel Agent Skills | Thiết kế API component và tách state khỏi phần hiển thị khi thực sự cần refactor. |
| systematic-debugging | [Superpowers](https://github.com/obra/superpowers) | Tái hiện lỗi, tìm nguyên nhân và kiểm chứng giả thuyết trước khi sửa. |
| test-driven-development | Superpowers | Thay đổi hành vi: kiểm thử lỗi trước, sửa tối thiểu và xác minh lại. |
| verification-before-completion | Superpowers | Đối chiếu kết quả lệnh vừa chạy trước khi tuyên bố hoàn tất. |
| playwright-cli | [Microsoft Playwright CLI](https://github.com/microsoft/playwright-cli) | Hướng dẫn kiểm tra tương tác, snapshot, mock API và ghi trace khi công cụ CLI khả dụng. |
| supabase-postgres-best-practices | [Supabase Agent Skills](https://github.com/supabase/agent-skills) | SQL, schema, index, pool kết nối và concurrency của PostgreSQL, kể cả khi chạy trên Neon. |
| sharp-edges | [Trail of Bits](https://github.com/trailofbits/skills) | Rà soát API dễ dùng sai, cấu hình nguy hiểm, lỗi bị bỏ qua và mặc định không an toàn. |
| better-auth-best-practices | [Better Auth](https://github.com/better-auth/skills) | Cấu hình Better Auth theo đúng phiên bản đang khóa trong package-lock.json; giữ adapter PostgreSQL và luồng API hiện tại. |
| email-and-password-best-practices | Better Auth | Email verification, reset mật khẩu và chính sách mật khẩu; đối chiếu với luồng OTP/link đang có trước khi chỉnh. |
| accessibility-engineering | [Addy Osmani Agent Skills](https://github.com/addyosmani/agent-skills) | Kiểm tra WCAG bằng axe và rà thủ công bàn phím, screen reader, tương phản, zoom. |
| observability-and-instrumentation | Addy Osmani Agent Skills | Log có cấu trúc, correlation ID và giới hạn dữ liệu nhạy cảm; chỉ thêm metrics/tracing khi có nơi nhận và câu hỏi vận hành rõ ràng. |

Chỉ chọn ba skills quy trình của Superpowers; không tự kích hoạt toàn bộ framework, hook, yêu cầu duyệt thiết kế hoặc cơ chế chạy nhiều agent. Chỉ chọn Sharp Edges từ Trail of Bits; không cài bộ công cụ blockchain, phân tích nhị phân hoặc các bộ không phục vụ ứng dụng web này.

## Cách phối hợp

1. Xác định tác vụ và đọc hướng dẫn Next.js đúng phiên bản đã cài.
2. Với lỗi, dùng Systematic Debugging để ghi nhận cách tái hiện và nguyên nhân. Với hành vi mới, viết kiểm thử phù hợp trước khi sửa.
3. Dùng Vercel cho mã React/Next.js, PostgreSQL Best Practices cho phần SQL hoặc kết nối, Sharp Edges cho các đường cấu hình và API liên quan.
4. Với UI, dùng Impeccable làm quy trình chính; Taste/Unslop/Emil/GSAP giải quyết đúng lớp trách nhiệm của mình.
5. Chạy kiểm tra tương ứng và đối chiếu kết quả bằng Verification Before Completion. Báo cáo kiểm thử trên API fixture, production và thiết bị thật riêng biệt.

Hướng dẫn Next.js đi kèm package và các quyết định sản phẩm trong DESIGN.md là ngữ cảnh cần đối chiếu với ví dụ upstream. Không tự thêm SWR, thư viện animation thứ hai, đổi provider hoặc chuyển app thành static export chỉ vì một ví dụ skill sử dụng chúng.

## Công cụ kiểm thử và trạng thái áp dụng

Dự án giữ bộ Chrome smoke chạy bằng CDP, với API fixture và ảnh giao diện. Đã bổ sung axe-core 4.14.1 vào bộ smoke để quét WCAG 2.2 A/AA trên các màn hình chính; báo cáo lỗi chặn lượt chạy và nêu node gây lỗi. Playwright CLI đã được cài ở devDependencies nhưng chưa thay thế Chrome fixture suite.

Các skills được tự nhận diện từ lượt trò chuyện tiếp theo. Trong lượt cài đặt, đã đọc trực tiếp manifest và các quy tắc liên quan để xác định cách tích hợp. Ví dụ: quy tắc React về state suy ra và composition phù hợp với cách tách đối chiếu bản nhập hồ sơ và hook clipboard hiện có; chưa đo hoặc tuyên bố tăng hiệu năng chỉ từ việc thêm hướng dẫn.

Better Auth đang khóa ở 1.7.30. Cấu hình hiện tại dùng trusted origin cố định, logger của thư viện tắt, OTP/link được băm và hết hạn sau 10 phút, OTP giới hạn ba lần thử, còn rate limit tập trung ở middleware PostgreSQL của ứng dụng. Không đưa các ví dụ cài CLI/migration mặc định của upstream vào dự án vì app dùng schema và HTTP adapter riêng.

Log HTTP hiện là JSON có request ID trả trong header, route được chuẩn hóa để không ghi token trong URL, và không ghi message lỗi hoặc body. Kiểm thử unit khóa tương quan request ID/status/route và xác nhận log không chứa email/mật khẩu. Hệ thống chưa có metrics, tracing hay alerting backend; không giả vờ đã có giám sát production khi chưa cấu hình nơi nhận.

## Kiểm tra nguồn và giấy phép

- Tải bằng Skill Installer từ repository chính thức, khóa theo commit cụ thể.
- Đã đối chiếu nội dung 165 tệp của tám thư mục với Git blob ở các commit đã chọn; không thực thi script upstream.
- Giữ UPSTREAM-LICENSE cho những repository có LICENSE, và UPSTREAM-SOURCE.txt trong từng thư mục.
- Vercel khai báo MIT trong frontmatter và README ở revision được chọn nhưng không có tệp LICENSE riêng. Ghi rõ tình trạng đó trong notice; không tự tạo thông tin bản quyền thay cho upstream.
- Trail of Bits dùng CC BY-SA 4.0; giữ attribution và giấy phép khi phân phối skills. Giấy phép này thuộc các tài liệu skill được sao chép, không được dùng để suy diễn rằng toàn bộ mã Chốt Kèo đã được đổi giấy phép.
- License text của các bộ có tệp riêng nằm trong `.agents/skills/*LICENSE*`; Unslop dùng CC BY 4.0 và giữ nguyên license cùng attribution.

## Cập nhật upstream ngày 2026-12-28

| Nhóm | Cập nhật |
| --- | --- |
| Taste | Đồng bộ lên 2.6 từ commit được pin trong lockfile; giữ bản sắc ứng dụng qua `DESIGN.md`, không dùng các mặc định landing page áp cho mọi dự án. |
| Emil | Đồng bộ `emil-design-eng` và `mobile-native`; thay ba skill đã upstream gộp (`animation-performance`, `interrupt-ui`, `review-animations`) bằng `improve-animations`. |
| GSAP | Đối chiếu cả tám skill với commit nguồn; nội dung không đổi, thêm khóa SHA/file count cho provenance. |
| Impeccable, Unslop | Đồng bộ về commit nguồn đã pin; giữ license và attribution riêng. Bỏ hook Claude-only khỏi Taste frontmatter trong bản Codex; gate vẫn chạy thủ công theo hướng dẫn. |

Upstream Emil đã gộp ba skill cũ vào `improve-animations`; danh mục không giữ bản sao lỗi thời. Có 26 bundle ở cấp thư mục và 41 tệp `SKILL.md` được Codex nhận diện, gồm 15 subskill của Taste. `agent-skills.lock.json` khóa nguồn cho từng bundle; `agent-skill-docs.lock.json` khóa hash của mọi tệp `SKILL.md`, kể cả subskill lồng bên trong.

## Phạm vi của 26 thư mục kỹ năng

| Nhóm | Thư mục | Dấu vết trong dự án |
| --- | --- | --- |
| Giao diện (3) | impeccable, design-taste-frontend, unslop | DESIGN.md, kiểm tra căn lề, cỡ chữ, công tắc và tên nút trong browser.ts. |
| Tương tác (3) | emil-design-eng, improve-animations, mobile-native | Menu cảm ứng, Escape, trả focus, ngắt cuộn, chuyển tab và giảm chuyển động. |
| Chuyển động React (6) | gsap-core, gsap-react, gsap-timeline, gsap-utils, gsap-plugins, gsap-performance | HomeMotion, ComparisonViewport và useListMotion quản lý timeline, giới hạn vị trí cuộn, Flip và thu hồi hiệu ứng. |
| Hướng dẫn có điều kiện (2) | gsap-frameworks, gsap-scrolltrigger | Dành cho framework ngoài React hoặc chức năng dùng ScrollTrigger. Dự án hiện dùng React và không nhập ScrollTrigger. |
| Thành phần (2) | react-best-practices, composition-patterns | WebVitals là thành phần riêng với callback ổn định, layout giữ phía máy chủ. |
| Quy trình (3) | systematic-debugging, test-driven-development, verification-before-completion | Tái hiện lỗi, bổ sung kiểm thử chỉ mục, báo cáo log, nhãn ảnh đại diện và chạy verify. |
| Dữ liệu và tài khoản (4) | supabase-postgres-best-practices, better-auth-best-practices, email-and-password-best-practices, sharp-edges | Migration 0007, kế hoạch đọc, cấu hình phát hành, kiểm thử xác thực và bảo vệ log. |
| Trình duyệt và vận hành (3) | playwright-cli, accessibility-engineering, observability-and-instrumentation | Dùng thư viện Playwright trong engines.ts, axe trong browser.ts và ops:report cho log HTTP. |

Các phép đo trong Playwright chỉ đại diện cho phiên mô phỏng. Trường slowestEvent ghi sự kiện tương tác dài nhất mà trình duyệt cung cấp, có thể trống khi không hỗ trợ hoặc dưới ngưỡng báo cáo. Chưa có dữ liệu hiệu năng từ người dùng thật. Kiểm tra axe cần bổ sung kiểm tra bằng trình đọc màn hình và thiết bị thật.
