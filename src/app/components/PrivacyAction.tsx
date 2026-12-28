'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, del, post } from '../../lib/api.ts';
import { statusLabels, type TripSummary } from '../../lib/trip-ui.ts';
import { Notice } from './client.tsx';
import StatusCard from './StatusCard.tsx';

type Kind = 'member' | 'account';

export function PrivacyAction({
  kind,
  endpoint,
  busy,
  onBusy,
  onComplete,
  blockingTrips = [],
  onBlocked,
}: {
  kind: Kind;
  endpoint: string;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onComplete: () => void;
  blockingTrips?: TripSummary[];
  onBlocked?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [unsettled, setUnsettled] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);
  const opener = useRef<HTMLButtonElement>(null);
  const confirmationField = useRef<HTMLInputElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const impactId = useId();
  const historyId = useId();
  const account = kind === 'account';
  const label = account ? 'Xóa tài khoản' : 'Xóa dữ liệu của tôi';
  const blocked = blockingTrips.length > 0;
  const confirmed = confirmation.trim().toUpperCase() === 'XOA';
  useEffect(() => {
    if (open) {
      if (blocked) group.current?.focus();
      else confirmationField.current?.focus();
    } else if (wasOpen.current) opener.current?.focus();
    wasOpen.current = open;
  }, [open, blocked]);
  useEffect(() => {
    if (unsettled) group.current?.focus();
  }, [unsettled]);

  function reset() {
    setOpen(false);
    setConfirmation('');
    setUnsettled(false);
    setError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || submitting.current || blocked || !confirmed) return;
    submitting.current = true;
    onBusy(true);
    setError(undefined);
    const body = unsettled ? { confirm: ['UNSETTLED'] } : {};
    try {
      const result = await (account
        ? del<{ done: boolean }>(endpoint, body)
        : post<{ done: boolean }>(endpoint, body));
      if (result?.done !== true) throw new Error('Phản hồi xóa dữ liệu không hợp lệ.');
      onComplete();
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'ERR_CONFIRM_REQUIRED' &&
        !unsettled &&
        Array.isArray(err.details?.reasons) &&
        err.details.reasons.includes('UNSETTLED')
      ) {
        setUnsettled(true);
      } else {
        setError(err);
        if (err instanceof ApiError && err.code === 'ERR_ACTIVE_TRIPS') onBlocked?.();
      }
    } finally {
      submitting.current = false;
      onBusy(false);
    }
  }

  if (!open)
    return (
      <button
        ref={opener}
        type="button"
        className="secondary privacy-open"
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
    );

  return (
    <div
      className="notice privacy-confirm"
      ref={group}
      tabIndex={-1}
      role="group"
      aria-label={`Xác nhận ${label.toLowerCase()}`}
    >
      <h3>{account ? 'Trước khi xóa tài khoản' : 'Trước khi xóa dữ liệu'}</h3>
      {blocked ? (
        <>
          <p>Hãy đóng hoặc hủy các kèo còn mở trước khi xóa tài khoản.</p>
          <ul className="plain-list">
            {blockingTrips.map((trip) => (
              <li key={trip.id}>
                <Link href={'/trips/' + encodeURIComponent(trip.id)}>{trip.name}</Link> ·{' '}
                {statusLabels[trip.status]}
              </li>
            ))}
          </ul>
          <button type="button" className="secondary" disabled={busy} onClick={reset}>
            Quay lại
          </button>
        </>
      ) : (
        <form onSubmit={submit} aria-busy={busy}>
          <p id={impactId}>
            {account
              ? 'Email đăng nhập sẽ bị xóa, hồ sơ của bạn trong các kèo sẽ được ẩn danh và các kèo đó sẽ không còn người quản lý.'
              : 'Tên hiển thị sẽ được ẩn danh. Ngân sách, lịch rảnh và phiếu của bạn sẽ bị xóa. Bạn sẽ mất quyền truy cập hồ sơ trong kèo này.'}
          </p>
          <p id={historyId}>
            Lịch sử số tiền được giữ lại. Hãy rà lại mô tả khoản chi nếu có thông tin cá nhân. Việc xóa không
            thể hoàn tác.
          </p>
          {unsettled && (
            <p className="notice warning" role="alert">
              Còn số dư hoặc khoản đang chờ. Lịch sử số tiền được giữ lại và các khoản đang chờ liên quan sẽ
              bị hủy. Hãy xác nhận thêm nếu bạn muốn tiếp tục.
            </p>
          )}
          <label>
            Gõ <strong>XOA</strong> để xác nhận
            <input
              ref={confirmationField}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
              maxLength={12}
              readOnly={busy}
              aria-describedby={impactId + ' ' + historyId}
            />
          </label>
          <div className="actions">
            <button type="submit" className="danger" disabled={busy || !confirmed}>
              {busy ? 'Đang xử lý…' : unsettled ? 'Vẫn xóa' : label}
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={reset}>
              Quay lại
            </button>
          </div>
          <Notice error={error} />
        </form>
      )}
    </div>
  );
}

export function PrivacyDone({ kind }: { kind: Kind }) {
  return (
    <StatusCard
      eyebrow="Dữ liệu của bạn"
      title={kind === 'account' ? 'Đã xóa tài khoản' : 'Đã ẩn danh hồ sơ'}
      focus
    >
      <p>
        {kind === 'account'
          ? 'Bạn đã đăng xuất khỏi tài khoản này.'
          : 'Phiên thành viên của bạn trong kèo này đã kết thúc.'}
      </p>
      <Link className="button" href="/">
        Về trang chủ
      </Link>
    </StatusCard>
  );
}
