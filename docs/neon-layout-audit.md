# Giao diện sau bổ sung Neon — 12/12/2026

GATE: OPEN. Consistency độc lập trên bản production: **38 FAIL / 32 WARN**, trước đó 40 FAIL / 32 WARN. Không sửa checker, không waiver, không coi đây là PASS toàn bộ Taste.

Đã đưa phần kết thành hai cột bằng nhau, cùng mép trên và gap 24px; điện thoại chuyển thành một cột. Giữ phong cách biển, ảnh có sẵn, GSAP và đèn mật khẩu. Hai finding split-pair về mép trên và đường bắt đầu cột phải đã hết; quy ước cạnh container của starter vẫn mở.

Build/TypeScript đạt. Chrome đạt khám phá cùng 8 nhóm luồng trên API fixture, bao gồm luồng reset Neon và đèn mật khẩu. Các kiểm tra logic/xác thực đạt 117 ca; ca Neon chạy trên PostgreSQL PGlite, không phải Neon cloud. Chưa xác nhận trên điện thoại thật, email thật hay dữ liệu cloud.

Nguồn checker: `.taste-skill/neon-layout/report.json`, `.taste-skill/neon-layout-check.log`.

| Nhóm còn FAIL | Số finding |
| --- | ---: |
| no-visual | 6 |
| copy-headings | 1 |
| motion-layer | 1 |
| section-tile | 4 |
| section-height | 8 |
| one-section | 5 |
| one-heading | 1 |
| container-edges | 8 |
| row-lines | 3 |
| split-pair | 1 |

## Chi tiết chưa đạt

Các dòng sau trích xuất phát hiện của công cụ để giữ lịch sử, không phải chỉ dẫn triển khai mới.

### 1440px

- **no-visual** — `main#main-content > section.finder-section.section-shell`: no picture, effect or mock in this section; a feature section needs a visual
- **no-visual** — `main#main-content > section.mood-section.section-shell`: pictures, effects and mocks cover 10% of this section; a feature section needs a visual (about 25% or more)
- **no-visual** — `section#cach-hoat-dong`: no picture, effect or mock in this section; a feature section needs a visual
- **copy-headings** — `h2#finder-title`: "Chọn ý tưởng chuyến đi" names no product, part, place or section (6 headings like it; at most one brand line per page) (and 5 more like it: "Ý tưởng cho chuyến đi.", "Phim ngắn bên bờ biển.", "Ý tưởng theo cảm hứng.", "Câu hỏi thường gặp.", ...)
- **motion-layer** — `html[data-motion]`: the page marks <html data-motion> but motion.css is not loaded: buttons, links, cards and photos answer nothing on hover
- **section-tile** — `section#phim-chuyen-di`: the section is 592px tall (0.66 screens at 1440x900), shorter than the screen: its tile (the screen from its top) shows 511px of it and 308px of the next section, its heading "Ý tưởng theo cảm hứng." on screen
- **section-tile** — `main#main-content > section.story-section.section-shell`: the section is 619px tall (0.69 screens at 1440x900), shorter than the screen: its tile (the screen from its top) shows 537px of it and 282px of the next section, its heading "Lên kèo trong 4 bước." on screen
- **section-tile** — `section#hoi-dap`: the section is 654px tall (0.73 screens at 1440x900), shorter than the screen: its tile (the screen from its top) shows 573px of it and 246px of the next section, its heading "Chuyến đi tiếp theo của hội mì" on screen
- **section-height** — `main#main-content > section.finder-section.section-shell`: the section is 333px tall (0.4 screens), 567px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
- **section-height** — `footer.travel-footer`: the section is 334px tall (0.4 screens), 566px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
- **section-height** — `section#kham-pha`: the section is 1469px tall (1.6 screens), 331px short of two screens (1800px): every section after the hero is one screen or two, 2px either way (and 6 more like it: "CHỐT KÈO CINEMA / 01Phim", "CÓ HẸN VỚI NHỮNG NGÀY ĐẸ", "KHÔNG CHỈ LÀ CHUYẾN ĐILê") (SR-2)
- **section-height** — `footer.travel-footer`: the section starts at 6783px, 417px above the screen grid (8 x 900px): sections start on whole screens (SR-2)
- **section-height** — `section#kham-pha`: the section starts at 1314px, 414px below the screen grid (1 x 900px): sections start on whole screens (SR-2)
- **section-height** — `section#cach-hoat-dong`: the section starts at 4832px, 332px below the screen grid (5 x 900px): sections start on whole screens (and 7 more like it: "KHÔNG CHỈ LÀ CHUYẾN ĐILê", "MỘT CHÚT TÙY HỨNG, MỘT C", "CÓ HẸN VỚI NHỮNG NGÀY ĐẸ") (SR-2)
- **section-height** — `section#kham-pha`: the section's content does not fit it: its lowest content ends 1466px below its top, past 1333px (the section less 72px of bottom padding and the 64px action bar) (SR-2)
- **section-height** — `footer.travel-footer`: the section's content does not fit it: its lowest content ends 309px below its top, past 198px (the section less 72px of bottom padding and the 64px action bar) (and 7 more like it: "Chuyến đi tiếp theoChọn ", "CHỐT KÈO CINEMA / 01Phim", "KHÔNG CHỈ LÀ CHUYẾN ĐILê") (SR-2)
- **one-section** — `h2#finder-title`: the screen at scroll 900px (stride 1) shows 333px of section 2 and the heading of section 2 whole and the content of 2 sections, over 24px each beside section 3: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
- **one-section** — `main#main-content > section.finder-section.section-shell`: the screen at scroll 980px (the top of section 2) shows 253px of section 2 and the content of 2 sections, over 24px each beside section 3: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
- **one-section** — `h2#mood-heading`: the screen at scroll 2790px (the top of section 4) shows 244px of section 5 and the heading of section 5 whole and the content of 2 sections, over 24px each beside section 4: a screen shows one section (another may peek 8px, 24px WARN) (and 7 more like it: scroll 3600px, scroll 6169px, scroll 4214px) (SR-4)
- **one-section** — `main#main-content > section.finder-section.section-shell > form.idea-finder`: a band: a box 96% of the section wide on a ground of its own that holds the heading or the intro: the section's own ground is the band (SR-4)
- **one-section** — `section#kham-pha > div.comparison-toolbar`: a band: a box 96% of the section wide on a ground of its own that holds only text: the section's own ground is the band (SR-4)
- **one-heading** — `h2#discovery-title`: headings of two sections show whole on one screen at 9 of 126 scroll positions (7.1%; at scroll 700, 750, 800, 850px), here with "Chọn ý tưởng chuyến đi": at most 3% on a desktop (SR-5)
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
- **split-pair** — `main#main-content > section.departure-banner > div.departure-content.section-shell`: the split does not run edge to edge on the container: its left column starts at 104px, the container's left at 80px; its right column ends at 1336px, the container's right at 1360px (SR-8)

### 390px

- **no-visual** — `main#main-content > section.finder-section.section-shell`: no picture, effect or mock in this section; a feature section needs a visual
- **no-visual** — `main#main-content > section.mood-section.section-shell`: pictures, effects and mocks cover 11% of this section; a feature section needs a visual (about 25% or more)
- **no-visual** — `section#cach-hoat-dong`: no picture, effect or mock in this section; a feature section needs a visual
- **section-tile** — `section#phim-chuyen-di`: the section is 639px tall (0.76 screens at 390x844), shorter than the screen: its tile (the screen from its top) shows 566px of it and 205px of the next section, its heading "Ý tưởng theo cảm hứng." on screen
