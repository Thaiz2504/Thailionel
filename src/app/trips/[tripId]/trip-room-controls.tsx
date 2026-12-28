'use client';

import { useRef, useState, type FormEvent } from 'react';
import { ApiError, get, patch, post } from '../../../lib/api.ts';
import { formatInstant } from '../../../lib/trip-ui.ts';
import { Notice } from '../../components/client.tsx';
import dynamic from 'next/dynamic';
import { useClipboard } from '../../components/useClipboard.ts';
const InviteCode = dynamic(() => import('./InviteCode'));

type Invite = { token: string; enabled: boolean; inviteVersion: number };
type Feedback = { error?: unknown; message?: string };

function ShareLink({ label, url }: { label: string; url: string }) {
  const { field, copy, pending, manual, message } = useClipboard(url, 'Đã sao chép link.');

  return (
    <>
      <label>
        {label}
        <input ref={field} readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
      </label>
      <button type="button" className="secondary" disabled={pending} aria-busy={pending} onClick={copy}>
        {pending ? 'Đang sao chép…' : 'Sao chép link'}
      </button>
      <Notice message={message} tone={manual ? 'info' : 'success'} />
    </>
  );
}

export function InviteShare({ endpoint, disabled }: { endpoint: string; disabled: boolean }) {
  const path = endpoint + '/invite';
  const [invite, setInvite] = useState<Invite | null>(null);
  const [rotating, setRotating] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [notice, setNotice] = useState<Feedback>({});

  async function update(action: () => Promise<Invite>, message?: string) {
    if (submitting.current || disabled) return;
    submitting.current = true;
    setBusy(true);
    setNotice({});
    setRotating(false);
    try {
      setInvite(await action());
      setNotice({ message });
    } catch (error) {
      setInvite(null);
      setNotice(
        error instanceof ApiError && error.code === 'ERR_VERSION'
          ? { message: 'Link mời đã được thay ở nơi khác. Tải lại để lấy link hiện tại.' }
          : { error },
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const working = busy || disabled;
  const url = invite?.enabled ? window.location.origin + '/invite/' + encodeURIComponent(invite.token) : '';

  return (
    <section className="panel trip-anchor" id="trip-invite" tabIndex={-1}>
      <h2>Mời bạn tham gia</h2>
      {!invite ? (
        <button type="button" disabled={working} onClick={() => void update(() => get<Invite>(path))}>
          {busy ? 'Đang tải…' : 'Mở quản lý link mời'}
        </button>
      ) : (
        <>
          <p>Link mời {invite.enabled ? 'đang mở' : 'đang khóa'}.</p>
          {url && !busy && <ShareLink key={url} label="Link mời" url={url} />}
          {url && !busy && !rotating && <InviteCode key={url} url={url} />}
          {rotating ? (
            <div className="notice" role="group" aria-label="Xác nhận thay link mời">
              <p>Link cũ sẽ hết hiệu lực. Thành viên đã tham gia vẫn vào được kèo.</p>
              <div className="actions">
                <button
                  type="button"
                  disabled={working}
                  onClick={() =>
                    void update(
                      () => post<Invite>(path + '/rotate', { version: invite.inviteVersion }),
                      'Đã thay link mời.',
                    )
                  }
                >
                  Xác nhận thay link
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={working}
                  onClick={() => setRotating(false)}
                >
                  Quay lại
                </button>
              </div>
            </div>
          ) : (
            <div className="actions">
              <button
                type="button"
                className="secondary"
                disabled={working}
                onClick={() =>
                  void update(
                    () => patch<Invite>(path, { enabled: !invite.enabled }),
                    invite.enabled ? 'Đã khóa link mời.' : 'Đã mở lại link mời.',
                  )
                }
              >
                {invite.enabled ? 'Khóa link mời' : 'Mở lại link mời'}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={working}
                onClick={() => setRotating(true)}
              >
                Thay link mời
              </button>
              <button
                type="button"
                className="secondary"
                disabled={working}
                onClick={() => void update(() => get<Invite>(path))}
              >
                Tải lại link
              </button>
            </div>
          )}
        </>
      )}
      <Notice error={notice.error} message={notice.message} />
    </section>
  );
}

type RecoveryTarget = { id: string; displayName: string };
type RecoveryLink = { url: string; expiresAt: string; displayName?: string };
type RecoveryShareProps =
  | { endpoint: string; disabled: boolean; memberId: string }
  | { endpoint: string; disabled: boolean; targets: RecoveryTarget[] };

export function RecoveryShare(props: RecoveryShareProps) {
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [selectedId, setSelectedId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [link, setLink] = useState<RecoveryLink | null>(null);
  const [error, setError] = useState<unknown>();
  const target = 'targets' in props ? props.targets.find(({ id }) => id === selectedId) : undefined;
  const working = busy || props.disabled;

  async function create(memberId: string, displayName?: string) {
    if (submitting.current || props.disabled) return;
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    setLink(null);
    setConfirming(false);
    try {
      const result = await post<{ token: string; expiresAt: string }>(
        props.endpoint + '/members/' + encodeURIComponent(memberId) + '/recovery-links',
      );
      setLink({
        url: window.location.origin + '/recover#' + result.token,
        expiresAt: result.expiresAt,
        displayName,
      });
    } catch (err) {
      setError(err);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    if ('memberId' in props) void create(props.memberId);
    else if (target) setConfirming(true);
  }

  function reset() {
    setLink(null);
    setError(undefined);
    setSelectedId('');
  }

  return (
    <section className="panel">
      <h2>{'targets' in props ? 'Khôi phục phiên cho thành viên' : 'Mở trên thiết bị khác'}</h2>
      {link ? (
        <>
          <p>
            Link{' '}
            {link.displayName && (
              <>
                của <strong>{link.displayName}</strong>{' '}
              </>
            )}
            dùng một lần, hết hạn lúc {formatInstant(link.expiresAt)} (giờ Việt Nam).
          </p>
          <ShareLink key={link.url} label="Link khôi phục" url={link.url} />
          <button type="button" className="secondary" onClick={reset}>
            Ẩn link
          </button>
        </>
      ) : confirming && target ? (
        <div className="notice" role="group" aria-label="Xác nhận tạo link khôi phục">
          <p>
            Các phiên hiện tại của <strong>{target.displayName}</strong> sẽ bị thu hồi ngay. Chỉ gửi riêng
            link mới cho người này.
          </p>
          <div className="actions">
            <button
              type="button"
              disabled={working}
              onClick={() => void create(target.id, target.displayName)}
            >
              Xác nhận tạo link
            </button>
            <button type="button" className="secondary" onClick={() => setConfirming(false)}>
              Quay lại
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={requestLink}>
          {'targets' in props ? (
            <label>
              Thành viên
              <select
                required
                value={target?.id ?? ''}
                onChange={(event) => setSelectedId(event.target.value)}
                disabled={working}
              >
                <option value="" disabled>
                  Chọn thành viên
                </option>
                {props.targets.map(({ id, displayName }) => (
                  <option key={id} value={id}>
                    {displayName}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="muted">
              Tạo link dùng một lần để mở đúng hồ sơ của bạn trên thiết bị hoặc trình duyệt khác.
            </p>
          )}
          <button type="submit" disabled={working || ('targets' in props && !target)}>
            {busy ? 'Đang tạo…' : 'Tạo link khôi phục'}
          </button>
        </form>
      )}
      <Notice error={error} />
    </section>
  );
}
