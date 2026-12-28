'use client';

import { useEffect, useState } from 'react';
import TravelIcon from './TravelIcon.tsx';
import styles from './ConnectionStatus.module.css';

export default function ConnectionStatus() {
  const [connection, setConnection] = useState<'offline' | 'restored' | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const offline = () => {
      clearTimeout(timer);
      setConnection('offline');
    };
    const online = () => {
      clearTimeout(timer);
      setConnection('restored');
      timer = setTimeout(() => setConnection(null), 6000);
    };
    if (!navigator.onLine) offline();
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, []);

  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {connection && (
        <div className={styles.note} data-connection={connection}>
          <TravelIcon name={connection === 'offline' ? 'warning' : 'check'} size={20} />
          <p>
            {connection === 'offline'
              ? 'Bạn đang ngoại tuyến. Giữ trang này mở và kiểm tra kết nối trước khi gửi lại.'
              : 'Đã có kết nối. Kiểm tra dữ liệu và thông báo kết quả trước khi tiếp tục.'}
          </p>
        </div>
      )}
    </div>
  );
}
