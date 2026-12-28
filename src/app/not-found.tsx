import Link from 'next/link';
import StatusCard from './components/StatusCard.tsx';

export default function NotFound() {
  return (
    <StatusCard eyebrow="Không tìm thấy trang · 404" title="Trang này không còn ở đây.">
      <p className="muted">
        Đường dẫn có thể chưa đúng hoặc trang đã được thay đổi. Bạn có thể trở về để tiếp tục tìm ý tưởng cho
        chuyến đi.
      </p>
      <div className="status-actions">
        <Link className="button" href="/">
          Về trang chủ
        </Link>
        <Link className="button secondary" href="/trips">
          Kèo của tôi
        </Link>
      </div>
    </StatusCard>
  );
}
