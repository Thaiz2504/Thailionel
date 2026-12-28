'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, post } from '../../../lib/api.ts';
import { formatDay } from '../../../lib/trip-ui.ts';
import { Notice, useRequestKey, useResource } from '../../components/client.tsx';
import JourneyAccess from '../../components/JourneyAccess.tsx';
import TravelIcon from '../../components/TravelIcon.tsx';

type Invite = { name: string; windowStart: string; windowEnd: string; accepting: boolean };

export default function InviteForm({ token }: { token: string }) {
  const router = useRouter();
  const url = '/api/invites/' + encodeURIComponent(token);
  const { data, error, loading, reload } = useResource<Invite>(url);
  const keyFor = useRequestKey();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [joinError, setJoinError] = useState<unknown>();
  const nameField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (joinError instanceof ApiError && joinError.code === 'ERR_NAME_TAKEN') nameField.current?.focus();
  }, [joinError]);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || busy || loading || error || !data?.accepting) return;
    submitting.current = true;
    const fields = new FormData(event.currentTarget);
    const body = {
      displayName: String(fields.get('displayName') ?? '').trim(),
      consent: fields.has('consent'),
    };
    setBusy(true);
    setJoinError(undefined);
    try {
      const result = await post<{ tripId: string }>(url + '/join', body, { idempotencyKey: keyFor(body) });
      router.replace('/trips/' + result.tripId);
    } catch (e) {
      setJoinError(e);
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <JourneyAccess kind="invite">
      <h1>{data?.name ?? 'Lời mời tham gia'}</h1>
      {loading && (
        <p role="status" className="loading-line">
          Đang kiểm tra lời mời…
        </p>
      )}
      <Notice error={error} />
      {Boolean(error) && !(error instanceof ApiError && error.code === 'ERR_LINK_INVALID') ? (
        <button onClick={reload}>Thử lại</button>
      ) : null}
      {data && !error && (
        <>
          <div className="access-trip-dates">
            <TravelIcon name="calendar" size={20} />
            <div>
              <span>Khung ngày dự kiến</span>
              <strong>
                {formatDay(data.windowStart)} – {formatDay(data.windowEnd)}
              </strong>
            </div>
          </div>
          {data.accepting ? (
            <>
              <p className="access-description">
                Chọn tên để mọi người nhận ra bạn. Bạn có thể tham gia bằng lời mời này mà không cần tạo tài
                khoản.
              </p>
              <form onSubmit={join} className="access-form" aria-busy={busy}>
                <fieldset disabled={busy || loading} aria-label="Thông tin tham gia">
                  <label htmlFor="invite-name">Tên bạn trong nhóm</label>
                  <input
                    ref={nameField}
                    id="invite-name"
                    name="displayName"
                    required
                    maxLength={40}
                    autoComplete="nickname"
                    placeholder="Ví dụ: Minh Anh"
                    aria-describedby="invite-name-hint"
                    aria-invalid={
                      (joinError instanceof ApiError && joinError.code === 'ERR_NAME_TAKEN') || undefined
                    }
                  />
                  <p id="invite-name-hint" className="access-hint">
                    Tối đa 40 ký tự. Dùng tên để nhóm dễ nhận ra bạn.
                  </p>
                  <label className="check access-consent">
                    <input type="checkbox" name="consent" required />
                    <span>
                      Tôi đồng ý chia sẻ tên và thông tin tham gia với nhóm. Ngân sách cá nhân chỉ hiển thị
                      cho tôi và người tổ chức.
                    </span>
                  </label>
                  <button type="submit" disabled={busy || loading}>
                    {busy ? 'Đang tham gia…' : 'Tham gia kèo'}
                  </button>
                </fieldset>
              </form>
            </>
          ) : (
            <div className="access-state-note">
              <TravelIcon name="users" size={24} />
              <h2>Kèo đã ngừng nhận thành viên mới</h2>
              <p>Liên hệ người tổ chức nếu bạn cần hỏi thêm về chuyến đi.</p>
            </div>
          )}
          <Notice error={joinError} />
          {joinError instanceof ApiError && joinError.code === 'ERR_NAME_TAKEN' && (
            <p className="small muted">
              Nếu đây là tên bạn đã dùng để tham gia, hãy mở link khôi phục hoặc xin người tổ chức cấp link
              mới.
            </p>
          )}
        </>
      )}
      {error instanceof ApiError && error.code === 'ERR_LINK_INVALID' && (
        <p className="access-description">
          Link mời có thể đã được thay hoặc không còn dùng được. Hãy nhờ người tổ chức gửi lại link hiện tại.
        </p>
      )}
    </JourneyAccess>
  );
}
