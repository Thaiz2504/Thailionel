'use client';

import { useState } from 'react';
import { ApiError, del } from '../../../lib/api.ts';
import { formatMoney, participationLabels, type TripOverview } from '../../../lib/trip-ui.ts';
import { Notice } from '../../components/client.tsx';
import type { RunAction } from './TripActions.tsx';

export default function TripMembers({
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
  const [targetId, setTargetId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  const canRemove = data.allowedActions.includes('REMOVE_MEMBER');
  const target = canRemove
    ? data.members.find((member) => member.id === targetId && member.canRemove)
    : undefined;
  const hasFinalOption = data.options.some((option) => option.id === data.trip.finalOptionId);

  function remove(memberId: string) {
    if (busy) return;
    setError(undefined);
    void run(async () => {
      try {
        await del(`${endpoint}/members/${encodeURIComponent(memberId)}`);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ERR_NOT_FOUND') {
          setTargetId(null);
          return 'Không tìm thấy thành viên để gỡ. Danh sách đã được tải lại.';
        }
        setError(err);
        return '';
      }
      setTargetId(null);
      return data.allowedActions.includes('MANAGE_INVITE')
        ? 'Đã gỡ thành viên. Bạn có thể thay link mời để người đó không dùng lại link cũ.'
        : 'Đã gỡ thành viên khỏi kèo.';
    });
  }

  return (
    <section className="panel trip-anchor" id="trip-members" tabIndex={-1}>
      <h2>Thành viên ({data.members.length})</h2>
      <ul className="item-list">
        {data.members.map((member) => (
          <li className="member" key={member.id}>
            <strong>
              {member.displayName}
              {member.id === data.me.id ? ' (bạn)' : ''}
            </strong>
            {member.isOrganizer && <span className="tag">Tổ chức</span>}
            <p className="small muted">
              {hasFinalOption
                ? participationLabels[member.participation]
                : member.daysDeclared + ' ngày rảnh'}
            </p>
            {member.budgetVnd != null && (
              <p className="small muted">Ngân sách {formatMoney(member.budgetVnd)}</p>
            )}
            {canRemove &&
              member.canRemove &&
              (target?.id === member.id ? (
                <div className="notice" role="group" aria-label={'Xác nhận gỡ ' + member.displayName}>
                  <p>
                    <strong>{member.displayName}</strong> sẽ mất quyền truy cập. Phiếu và ngày rảnh của thành
                    viên này sẽ rời khỏi thống kê. Lịch sử số tiền được giữ lại.
                  </p>
                  <div className="actions">
                    <button
                      type="button"
                      className="danger"
                      disabled={busy}
                      onClick={() => remove(member.id)}
                    >
                      Xác nhận gỡ
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        setTargetId(null);
                        setError(undefined);
                      }}
                    >
                      Quay lại
                    </button>
                  </div>
                  <Notice error={error} />
                </div>
              ) : (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || !!target}
                  aria-label={'Gỡ ' + member.displayName}
                  onClick={() => {
                    setTargetId(member.id);
                    setError(undefined);
                  }}
                >
                  Gỡ
                </button>
              ))}
          </li>
        ))}
      </ul>
      {data.role === 'ORGANIZER' && data.voters && data.options.length > 0 && (
        <details className="ledger-details">
          <summary>Chi tiết phiếu của thành viên</summary>
          <p className="muted small">Thông tin này chỉ hiển thị với người tổ chức.</p>
          <ul className="item-list">
            {data.members.map((member) => {
              const ballot = data.voters?.find((voter) => voter.member_id === member.id);
              return (
                <li key={member.id}>
                  <strong>{member.displayName}</strong>
                  <p className="small muted">
                    {!ballot
                      ? 'Chưa bình chọn'
                      : ballot.none_of_them
                        ? 'Không đi được phương án nào'
                        : data.options
                            .filter((option) => ballot.option_ids.includes(option.id))
                            .map((option) => option.title)
                            .join(', ')}
                  </p>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
