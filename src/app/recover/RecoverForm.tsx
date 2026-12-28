'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, post } from '../../lib/api.ts';
import { Notice } from '../components/client.tsx';
import JourneyAccess from '../components/JourneyAccess.tsx';
import TravelIcon from '../components/TravelIcon.tsx';

export default function RecoverForm() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);

  useEffect(() => {
    function readLink() {
      const { hash, pathname, search } = window.location;
      if (!hash) {
        setToken((current) => current ?? null);
        return;
      }
      window.history.replaceState(window.history.state, '', pathname + search);
      const value = hash.slice(1);
      setToken(/^[A-Za-z0-9_-]{43}$/.test(value) ? value : null);
      setError(undefined);
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);

  async function redeem() {
    if (!token || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const result = await post<{ tripId: string }>('/api/recovery/redeem', { token });
      router.replace('/trips/' + encodeURIComponent(result.tripId));
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.code === 'ERR_RECOVERY_INVALID') {
        setToken((current) => (current === token ? null : current));
      }
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <JourneyAccess kind="recover">
      <h1>Khôi phục truy cập</h1>
      <p className="access-description">Mở lại hồ sơ thành viên trong kèo trên trình duyệt này.</p>
      {token === undefined && (
        <p role="status" className="loading-line">
          Đang đọc link khôi phục…
        </p>
      )}
      {token === null && !error && (
        <div className="access-state-note">
          <TravelIcon name="compass" size={24} />
          <h2>Bạn cần link khôi phục</h2>
          <p>Mở đầy đủ link khôi phục. Nếu đã mất link, hãy xin người tổ chức cấp link mới.</p>
        </div>
      )}
      {token && (
        <form
          className="access-form"
          aria-busy={busy}
          onSubmit={(event) => {
            event.preventDefault();
            void redeem();
          }}
        >
          <div className="access-state-note">
            <TravelIcon name="check" size={24} />
            <h2>Sẵn sàng mở lại hồ sơ</h2>
            <p>Link chỉ dùng được một lần. Bấm Tiếp tục khi bạn muốn khôi phục truy cập.</p>
          </div>
          <button type="submit" disabled={busy}>
            {busy ? 'Đang khôi phục…' : 'Tiếp tục'}
          </button>
        </form>
      )}
      {error instanceof ApiError && error.code === 'ERR_RECOVERY_INVALID' ? (
        <p className="notice error" role="alert">
          Link đã hết hạn, đã được dùng hoặc không hợp lệ. Hãy xin người tổ chức cấp link mới.
        </p>
      ) : (
        <Notice error={error} />
      )}
    </JourneyAccess>
  );
}
