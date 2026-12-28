import Link from 'next/link';
import TravelIcon from './TravelIcon.tsx';
import FooterShore from './FooterShore.tsx';

export default function TravelFooter() {
  return (
    <footer className="travel-footer closing">
      <FooterShore />
      <div className="footer-main wrap">
        <div>
          <Link className="brand footer-brand" href="/">
            <span aria-hidden="true">
              <TravelIcon name="arrow" size={28} />
            </span>{' '}
            Chốt Kèo
            <span className="brand-dot" aria-hidden="true">
              .
            </span>
          </Link>
          <p>Cùng chọn ngày, bình chọn điểm đến và chia chi phí cho chuyến đi.</p>
        </div>
        <nav aria-label="Khám phá ở chân trang">
          <strong className="footer-heading">Khám phá</strong>
          <Link href="/#kham-pha">Ý tưởng chuyến đi</Link>
          <Link href="/#cach-hoat-dong">Cách hoạt động</Link>
          <Link href="/#hoi-dap">Câu hỏi thường gặp</Link>
        </nav>
        <nav aria-label="Chuyến đi ở chân trang">
          <strong className="footer-heading">Chuyến đi</strong>
          <Link href="/trips">
            Kèo của tôi <TravelIcon name="arrow" size={16} />
          </Link>
          <Link href="/account">Hồ sơ cá nhân</Link>
          <Link href="/#phim-chuyen-di">Xem phim du lịch</Link>
        </nav>
      </div>
      <div className="footer-bottom wrap">
        <TravelIcon name="waves" size={20} /> Lên lịch cùng nhau. Mang kỷ niệm về.
      </div>
    </footer>
  );
}
