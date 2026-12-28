'use client';

import Link from 'next/link';
import StatusCard from './components/StatusCard.tsx';

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <StatusCard eyebrow="Chưa thể mở nội dung" title="Có sự cố khi tải trang." focus>
      <p className="muted">
        Bạn hãy thử tải lại nội dung. Nếu vẫn chưa mở được, bạn có thể trở về trang chủ rồi thử lại sau.
      </p>
      <div className="status-actions">
        <button type="button" onClick={retry}>
          Thử lại nội dung
        </button>
        <Link className="button secondary" href="/">
          Về trang chủ
        </Link>
      </div>
    </StatusCard>
  );
}
