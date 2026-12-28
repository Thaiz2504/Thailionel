# Đối chiếu giao diện biển — 12/12/2026

GATE: OPEN — trạng thái gate trước vẫn mở; không chạy lại hoặc sửa lịch sử gate. Kết quả dưới đây là consistency độc lập trên bản production cuối. Không thêm waiver.

## Kết quả

- Taste ở 1440/390px: **47 FAIL, 36 WARN**, trước đó **56 FAIL, 41 WARN**. Số finding được cộng theo kích thước, khác cách gộp của gate.
- Kiểu nút: 9 → 4 FAIL. Khoảng cách section: 2 → 0 FAIL, vẫn có WARN. Viền phân cách section: 2 → 1 FAIL.
- Hero-fill, hero-screen, flush, tương phản, tap-size, nav-covers, spill, off-viewport, collide và focus đều PASS. Sweep 1280/1152/1024/896/768 không có finding.
- Lượt 320×640px không có FAIL; còn WARN chỉ dẫn cuộn cuối hero chưa nằm trọn màn hình đầu. Nút tạo kèo vẫn đạt fold-action; người dùng cuộn để xem phần còn lại.
- Build production/TypeScript và khám phá + 8 nhóm kiểm thử Chrome đạt sau bản sửa cuối, sử dụng API fixture. Đèn mật khẩu và cleanup/ngắt GSAP tiếp tục đạt. Chưa kiểm tra điện thoại thật hoặc Supabase thật.

## Phối hợp ba bộ hướng dẫn

Taste cho lề đọc, hệ nút và thứ bậc nội dung; Emil cho phản hồi ngắn, vùng chạm và thao tác bàn phím; GSAP tiếp tục sở hữu reveal/parallax có cleanup, không thêm hệ animation khác. Giữ bảng màu biển, ảnh có sẵn, navy, nền cát và đèn mật khẩu. Không thêm dữ liệu, đánh giá hay tài sản minh họa giả.

## Các nhóm lỗi còn mở

Không coi các phát hiện là đã giải quyết chỉ vì khác starter. Các quy ước chiều cao nguyên màn hình, .wrap, moment và motion kit vẫn mở; ưu tiên chiều cao tự nhiên để biểu mẫu và nội dung dài đọc đủ. Nút điều khiển trên ảnh giữ nền navy riêng để bảo đảm tương phản.

| Nhóm | FAIL |
| --- | ---: |
| no-visual | 5 |
| text-only | 4 |
| button-styles | 4 |
| copy-headings | 1 |
| copy-actions | 2 |
| motion-layer | 1 |
| section-tile | 4 |
| section-height | 8 |
| section-air | 1 |
| one-section | 5 |
| one-heading | 1 |
| container-edges | 8 |
| row-lines | 3 |

## Chi tiết FAIL từ checker

Nguồn: `.taste-skill/coastal-final/report.json`, log `.taste-skill/coastal-final-check.log`. Đây là trích xuất nguyên văn phát hiện của công cụ, không phải yêu cầu triển khai mới.

### 1440px

- **no-visual** — `main#main-content > section.mood-section.section-shell`: pictures, effects and mocks cover 10% of this section; a feature section needs a visual (about 25% or more)
- **no-visual** — `section#cach-hoat-dong`: no picture, effect or mock in this section; a feature section needs a visual
- **text-only** — `section#hoi-dap`: the section is only text: no picture, icon, mock or effect in it (2 sections like it at this width)
- **text-only** — `main#main-content > section.departure-banner`: the closing section is only text: no picture, icon, mock or effect in it (2 sections like it at this width)
- **button-styles** — `(one screen)`: 3 button styles on one screen: soft, fill #e7f3fa, outline #c8dde9 ("Kèo của tôi"); soft, fill #0369a1 ("Tạo kèo"); soft, fill #15364b, outline #15364b ("▷ Bật chút chuyển động"); the odd one out: "▷ Bật chút chuyển động"
- **button-styles** — `(the page)`: 4 button styles on the page: soft, fill #e7f3fa, outline #c8dde9 x6 ("Kèo của tôi"); soft, fill #15364b, outline #15364b x2 ("▷ Bật chút chuyển động"); soft, fill #0369a1 x5 ("Tạo kèo"); soft, outline #c8dde9 x1 ("Xem so sánh (0/3)")
- **copy-headings** — `h2#finder-title`: "Chọn ý tưởng chuyến đi" names no product, part, place or section (6 headings like it; at most one brand line per page) (and 5 more like it: "Ý tưởng cho chuyến đi.", "Phim ngắn bên bờ biển.", "Ý tưởng theo cảm hứng.", "Câu hỏi thường gặp.", ...)
- **copy-actions** — `main#main-content > section.escape-hero > div.hero-bottom > a`: 3 actions in the hero ("▷ Bật chút chuyển động", "Tạo kèo", "CUỘN ĐỂ KHÁM PHÁ ↓"); at most 2
- **motion-layer** — `html[data-motion]`: the page marks <html data-motion> but motion.css is not loaded: buttons, links, cards and photos answer nothing on hover
- **section-tile** — `section#phim-chuyen-di`: the section is 592px tall (0.66 screens at 1440x900), shorter than the screen: its tile (the screen from its top) shows 511px of it and 308px of the next section, its heading "Ý tưởng theo cảm hứng." on screen
- **section-tile** — `section#hoi-dap`: the section is 532px tall (0.59 screens at 1440x900), shorter than the screen: its tile (the screen from its top) shows 451px of it and 368px of the next section, its heading "Chuyến đi tiếp theo của hội mì" on screen
- **section-height** — `main#main-content > section.finder-section.section-shell`: the section is 312px tall (0.3 screens), 588px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
- **section-height** — `footer.travel-footer`: the section is 334px tall (0.4 screens), 566px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
- **section-height** — `main#main-content > section.departure-banner`: the section is 448px tall (0.5 screens), 452px short of one screen (900px): every section after the hero is one screen or two, 2px either way (and 6 more like it: "TRƯỚC KHI XÁCH BA LÔCâu ", "ĐIỀU THÚ VỊ Ở NGOÀI KIAÝ", "CHỐT KÈO CINEMA / 01Phim") (SR-2)
- **section-height** — `section#kham-pha`: the section starts at 1292px, 392px below the screen grid (1 x 900px): sections start on whole screens (SR-2)
- **section-height** — `section#cach-hoat-dong`: the section starts at 4823px, 323px below the screen grid (5 x 900px): sections start on whole screens (SR-2)
- **section-height** — `main#main-content > section.story-section.section-shell`: the section starts at 4205px, 295px above the screen grid (5 x 900px): sections start on whole screens (and 7 more like it: "CÓ HẸN VỚI NHỮNG NGÀY ĐẸ", "MỘT CHÚT TÙY HỨNG, MỘT C", "↗ Chốt Kèo.Chuyện lịch đ") (SR-2)
- **section-height** — `section#kham-pha`: the section's content does not fit it: its lowest content ends 1479px below its top, past 1346px (the section less 72px of bottom padding and the 64px action bar) (SR-2)
- **section-height** — `footer.travel-footer`: the section's content does not fit it: its lowest content ends 309px below its top, past 198px (the section less 72px of bottom padding and the 64px action bar) (and 7 more like it: "Chuyến đi tiếp theoChọn ", "CHỐT KÈO CINEMA / 01Phim", "KHÔNG CHỈ LÀ CHUYẾN ĐILê") (SR-2)
- **section-air** — `section#kham-pha > div.discovery-toolbar`: a bottom border across 100% of the container, between the section's content: sections and their parts are told apart by air and ground, not lines (SR-3)
- **one-section** — `footer.travel-footer`: the screen at scroll 5985px (the top of section 9) shows 334px of section 10 and the content of 2 sections, over 24px each beside section 9: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
- **one-section** — `h2#finder-title`: the screen at scroll 900px (stride 1) shows 311px of section 2 and the heading of section 2 whole and the content of 2 sections, over 24px each beside section 3: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
- **one-section** — `h2#departure-title`: the screen at scroll 5506px (the top of section 8) shows 304px of section 9 and the heading of section 9 whole and the content of 2 sections, over 24px each beside section 8: a screen shows one section (another may peek 8px, 24px WARN) (and 7 more like it: scroll 2781px, scroll 3600px, scroll 980px) (SR-4)
- **one-section** — `main#main-content > section.finder-section.section-shell > form.idea-finder`: a band: a box 96% of the section wide on a ground of its own that holds the heading or the intro: the section's own ground is the band (SR-4)
- **one-section** — `section#kham-pha > div.comparison-toolbar`: a band: a box 96% of the section wide on a ground of its own that holds only text: the section's own ground is the band (SR-4)
- **one-heading** — `h2#discovery-title`: headings of two sections show whole on one screen at 15 of 120 scroll positions (12.5%; at scroll 650, 700, 750, 800px), here with "Chọn ý tưởng chuyến đi": at most 3% on a desktop (SR-5)
- **container-edges** — `main#main-content > section.escape-hero`: the content of section 1 runs 80px from the left and 39px from the right (read from its outermost blocks: no .wrap): the page's container starts at 104px; 80 and 39px are not one margin (one container, equal margins, 2px either way) (SR-6)
- **container-edges** — `section#cach-hoat-dong`: the content of section 7 runs 80px from the left and 80px from the right (read from its outermost blocks: no .wrap): the page's container starts at 104px (one container, equal margins, 2px either way) (and 2 more like it: "CÓ HẸN VỚI NHỮNG NGÀY ĐẸ", "↗ Chốt Kèo.Chuyện lịch đ") (SR-6)
- **container-edges** — `a.skip-link`: a <a> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (SR-6)
- **container-edges** — `header.site-header`: a <header> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (and 20 more like it: "▷Bật chút chuyển động 4 ", "↗ Chốt Kèo.Chuyện lịch đ", "ⅡDừng hiệu ứng↑Về đầu") (SR-6)
- **container-edges** — `main#main-content > section.escape-hero > div.escape-hero-shade`: a box runs 20-1420px, outside the container lines of section 1 at 80-1401px: full width is for background layers and grounds only (SR-6)
- **container-edges** — `header.site-header > nav.site-nav > a.brand > span:nth-of-type(1)`: a box runs 102-141px, outside the container lines of the nav at 104-1336px: full width is for background layers and grounds only (SR-6)
- **container-edges** — `h2#story-title`: the h2 starts 648px right of the container's left: every h1 and h2 starts on it, 2px either way (and 8 more like it: x 189, "Chọn ý tưởng chuyến đi", x 165) (SR-6)
- **container-edges** — `input#idea-search`: a box over half the container wide runs 104-736px, not on the container's lines at 104-1336px (and 4 more like it: "SOMEWHERE WE’D RATHER BE", main#main-content > section.escape-hero > div.hero-media-layer > img.escape-hero-image, main#main-content > section.escape-hero > div.escape-hero-shade) (SR-6)
- **row-lines** — `section#cach-hoat-dong > div.section-shell > div.journey-steps`: a row of 4 items: its first item starts at 104px, the container's left line at 80px; its last item ends at 1336px, the container's right line at 1360px (2px either way) (SR-7)
- **row-lines** — `footer.travel-footer > div.footer-main`: a row of 3 items: its first item starts at 104px, the container's left line at 80px; its last item ends at 1336px, the container's right line at 1360px (2px either way) (SR-7)
- **row-lines** — `footer.travel-footer > div.footer-bottom`: a row of 2 items: its first item starts at 104px, the container's left line at 80px; its last item ends at 1336px, the container's right line at 1360px (2px either way) (SR-7)

### 390px

- **no-visual** — `main#main-content > section.finder-section.section-shell`: no picture, effect or mock in this section; a feature section needs a visual
- **no-visual** — `main#main-content > section.mood-section.section-shell`: pictures, effects and mocks cover 11% of this section; a feature section needs a visual (about 25% or more)
- **no-visual** — `section#cach-hoat-dong`: no picture, effect or mock in this section; a feature section needs a visual
- **text-only** — `section#hoi-dap`: the section is only text: no picture, icon, mock or effect in it (2 sections like it at this width)
- **text-only** — `main#main-content > section.departure-banner`: the closing section is only text: no picture, icon, mock or effect in it (2 sections like it at this width)
- **button-styles** — `(one screen)`: 3 button styles on one screen: soft, fill #e7f3fa, outline #c8dde9 ("Kèo của tôi"); soft, fill #0369a1 ("Tạo kèo"); soft, fill #15364b, outline #15364b ("▷ Bật chút chuyển động"); the odd one out: "▷ Bật chút chuyển động"
- **button-styles** — `(the page)`: 4 button styles on the page: soft, fill #e7f3fa, outline #c8dde9 x6 ("Kèo của tôi"); soft, fill #15364b, outline #15364b x2 ("▷ Bật chút chuyển động"); soft, fill #0369a1 x5 ("Tạo kèo"); soft, outline #c8dde9 x1 ("Xem so sánh (0/3)")
- **copy-actions** — `main#main-content > section.escape-hero > div.hero-bottom > a`: 3 actions in the hero ("▷ Bật chút chuyển động", "Tạo kèo", "CUỘN ĐỂ KHÁM PHÁ ↓"); at most 2
- **section-tile** — `section#phim-chuyen-di`: the section is 639px tall (0.76 screens at 390x844), shorter than the screen: its tile (the screen from its top) shows 566px of it and 205px of the next section, its heading "Ý tưởng theo cảm hứng." on screen
- **section-tile** — `section#hoi-dap`: the section is 631px tall (0.75 screens at 390x844), shorter than the screen: its tile (the screen from its top) shows 558px of it and 213px of the next section, its heading "Chuyến đi tiếp theo của hội mì" on screen
