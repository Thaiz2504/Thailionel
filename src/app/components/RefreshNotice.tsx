'use client';

import { Notice } from './client.tsx';
import TravelIcon from './TravelIcon.tsx';
import styles from './RefreshNotice.module.css';

export default function RefreshNotice({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error?: unknown;
  onRetry: () => void;
}) {
  if (!loading && !error) return null;
  return (
    <div className={styles.notice} data-refresh-state={loading ? 'loading' : 'error'}>
      <div className={styles.content}>
        {loading ? (
          <p className={styles.progress} role="status">
            <TravelIcon name="refresh" size={20} /> Đang cập nhật dữ liệu…
          </p>
        ) : (
          <>
            <Notice error={error} />
            <p className={styles.hint}>
              Nội dung bên dưới là dữ liệu đã tải trước đó. Hãy cập nhật lại trước khi tiếp tục.
            </p>
          </>
        )}
      </div>
      {!loading && (
        <button type="button" className="secondary" onClick={onRetry}>
          <TravelIcon name="refresh" size={18} /> Thử cập nhật lại
        </button>
      )}
    </div>
  );
}
