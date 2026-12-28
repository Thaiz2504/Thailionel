'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, del, patch, post } from '../../../lib/api.ts';
import { formatInstant, vnDeadline, type TripOverview } from '../../../lib/trip-ui.ts';
import type { RunAction } from './TripActions.tsx';

type Decision = { kind: 'poll'; version: number } | { kind: 'close' | 'cancel'; unsettled: boolean };

export default function TripManagement({
  data,
  endpoint,
  busy,
  run,
}: {
  data: TripOverview;
  endpoint: string;
  busy: boolean;
  run: RunAction;
}) {
  const { trip, allowedActions } = data;
  const [decision, setDecision] = useState<Decision | null>(null);
  const decisionPanel = useRef<HTMLDivElement>(null);
  const scope = useRef<HTMLElement>(null);
  const previousKind = useRef<Decision['kind'] | null>(null);
  const hadDecision = useRef(false);
  useEffect(() => {
    if (decision) decisionPanel.current?.focus();
    else if (hadDecision.current && previousKind.current)
      scope.current
        ?.querySelector<HTMLButtonElement>('button[data-management-action=' + previousKind.current + ']')
        ?.focus();
    hadDecision.current = Boolean(decision);
  }, [decision]);
  function begin(pending: Decision) {
    previousKind.current = pending.kind;
    setDecision(pending);
  }
  const canAdjust = allowedActions.includes('ADJUST');
  const canFinish = allowedActions.includes('CLOSE_OR_CANCEL');
  const working = busy || decision !== null;
  const deadline = trip.status === 'VOTING' ? trip.voteDeadline : trip.confirmDeadline;
  const deadlineKey = trip.status === 'VOTING' ? 'voteDeadline' : 'confirmDeadline';

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      await patch(endpoint, { name: String(fields.get('name')).trim(), version: trip.version });
      return 'Đã đổi tên kèo.';
    });
  }

  function extend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working || !deadline) return;
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      await patch(endpoint, { [deadlineKey]: vnDeadline(String(fields.get('deadline'))) });
      return trip.status === 'VOTING' ? 'Đã gia hạn bình chọn.' : 'Đã gia hạn xác nhận tham gia.';
    });
  }

  function confirm(pending: Decision) {
    void run(async () => {
      if (pending.kind === 'poll') {
        try {
          await del(endpoint + '/poll', { version: pending.version });
        } catch (error) {
          if (error instanceof ApiError && (error.code === 'ERR_VERSION' || error.code === 'ERR_HAS_BALLOTS'))
            setDecision(null);
          throw error;
        }
        setDecision(null);
        return 'Đã hủy vòng bình chọn. Nhóm có thể cập nhật lịch rảnh.';
      }
      try {
        await post(endpoint + '/' + pending.kind, pending.unsettled ? { confirm: ['UNSETTLED'] } : {});
      } catch (error) {
        if (
          !pending.unsettled &&
          error instanceof ApiError &&
          error.code === 'ERR_CONFIRM_REQUIRED' &&
          Array.isArray(error.details?.reasons) &&
          error.details.reasons.includes('UNSETTLED')
        ) {
          setDecision({ ...pending, unsettled: true });
          return '';
        }
        throw error;
      }
      setDecision(null);
      return pending.kind === 'close' ? 'Đã đóng kèo.' : 'Đã hủy kèo.';
    });
  }

  const decisionLabel =
    decision?.kind === 'poll' ? 'Hủy vòng bình chọn' : decision?.kind === 'close' ? 'Đóng kèo' : 'Hủy kèo';

  return (
    <section className="panel trip-management" ref={scope}>
      <h2>Quản lý kèo</h2>
      {canAdjust && (
        <>
          <form onSubmit={rename} className="management-form" aria-label="Đổi tên kèo">
            <label>
              Tên kèo
              <input
                key={trip.name}
                name="name"
                defaultValue={trip.name}
                maxLength={80}
                required
                disabled={working}
              />
            </label>
            <button type="submit" className="secondary" disabled={working}>
              Lưu tên kèo
            </button>
          </form>
          {deadline && (
            <form key={deadline} onSubmit={extend} className="management-form" aria-label="Gia hạn kèo">
              <label>
                {trip.status === 'VOTING' ? 'Hạn bình chọn mới' : 'Hạn xác nhận mới'} (giờ Việt Nam)
                <input type="datetime-local" name="deadline" required disabled={working} />
              </label>
              <p className="muted small">Hạn hiện tại {formatInstant(deadline)} (giờ Việt Nam).</p>
              <button type="submit" className="secondary" disabled={working}>
                Gia hạn
              </button>
            </form>
          )}
        </>
      )}
      <div className="management-state-actions">
        <h3>Thay đổi trạng thái</h3>
        <p className="small muted">Đọc thông tin ở bước xác nhận trước khi tiếp tục.</p>
        {decision ? (
          <div
            className="notice management-decision"
            ref={decisionPanel}
            tabIndex={-1}
            role="group"
            aria-label={'Xác nhận ' + decisionLabel.toLowerCase()}
          >
            <p>
              {decision.kind === 'poll'
                ? 'Vòng bình chọn và các phương án sẽ bị xóa nếu chưa có phiếu hợp lệ.'
                : 'Bình chọn và xác nhận tham gia sẽ dừng sau thao tác này.'}
            </p>
            {decision.kind !== 'poll' && decision.unsettled && (
              <p>Còn số dư hoặc khoản đang chờ. Xác nhận thêm nếu bạn vẫn muốn tiếp tục.</p>
            )}
            <div className="actions">
              <button type="button" disabled={busy} onClick={() => confirm(decision)}>
                {decisionLabel}
              </button>
              <button type="button" className="secondary" disabled={busy} onClick={() => setDecision(null)}>
                Quay lại
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {canAdjust && trip.status === 'VOTING' && (
              <button
                type="button"
                disabled={busy}
                className="secondary"
                data-management-action="poll"
                onClick={() => begin({ kind: 'poll', version: trip.version })}
              >
                Hủy vòng bình chọn
              </button>
            )}
            {canFinish && trip.status === 'FINALIZED' && (
              <button
                type="button"
                disabled={busy}
                className="secondary"
                data-management-action="close"
                onClick={() => begin({ kind: 'close', unsettled: false })}
              >
                Đóng kèo
              </button>
            )}
            {canFinish && (
              <button
                type="button"
                disabled={busy}
                className="secondary"
                data-management-action="cancel"
                onClick={() => begin({ kind: 'cancel', unsettled: false })}
              >
                Hủy kèo
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
