'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import TripManagement from './TripManagement.tsx';
import TripMembers from './TripMembers.tsx';
import TripLedger from './TripLedger.tsx';
import TripDashboard, { TripOverviewProgress } from './TripDashboard.tsx';
import RoomNavigation from './RoomNavigation.tsx';
import RoomSections from './RoomSections.tsx';
import GroupAvailability from './GroupAvailability.tsx';
import TripPlanTools from './TripPlanTools.tsx';
import TripPreparation from './TripPreparation.tsx';
import TripActivity from './TripActivity.tsx';
import Itinerary from './Itinerary';
import MyTripData from './MyTripData.tsx';
import { InviteShare, RecoveryShare } from './trip-room-controls.tsx';
import { ApiError, del, put } from '../../../lib/api.ts';
import {
  formatDay,
  formatInstant,
  formatMoney,
  participationLabels,
  type TripOverview,
} from '../../../lib/trip-ui.ts';
import { Notice, useDeadlineRefresh, useResource } from '../../components/client.tsx';
import { PrivacyDone } from '../../components/PrivacyAction.tsx';
import { AvailabilityForm, FinalizeForm, OpenPollForm, PollOptions, type RunAction } from './TripActions.tsx';
import LiveUpdates, { markUnsaved } from '../../components/LiveUpdates.tsx';
import { clearFormDrafts, draftKey } from '../../../lib/form-draft.ts';
import ResourceState from '../../components/ResourceState.tsx';
import RefreshNotice from '../../components/RefreshNotice.tsx';
import StatusCard from '../../components/StatusCard.tsx';

export default function TripRoom({ tripId, showExpenses }: { tripId: string; showExpenses: boolean }) {
  const roomUrl = '/trips/' + encodeURIComponent(tripId);
  const endpoint = '/api' + roomUrl;
  const { data, error, loading, reload } = useResource<TripOverview>(endpoint);
  useDeadlineRefresh(
    data?.trip.status === 'VOTING'
      ? data.trip.voteDeadline
      : data?.trip.status === 'FINALIZED'
        ? data.trip.confirmDeadline
        : null,
    data?.serverTime,
    reload,
  );
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const scope = useRef<HTMLDivElement>(null);
  const submittedForm = useRef<HTMLFormElement | null>(null);
  const [privacyDone, setPrivacyDone] = useState(false);
  const [notice, setNotice] = useState<{ message?: string; error?: unknown }>({});

  const run: RunAction = async (work) => {
    if (submitting.current || busy || loading || error) return;
    submitting.current = true;
    setBusy(true);
    setNotice({});
    try {
      const message = await work();
      if (message) {
        if (submittedForm.current) delete submittedForm.current.dataset.unsaved;
        submittedForm.current = null;
        setNotice({ message });
        reload();
      }
    } catch (e) {
      setNotice({ error: e });
      if (
        e instanceof ApiError &&
        (e.code === 'ERR_VERSION' || e.code === 'ERR_STATE' || e.code === 'ERR_DEADLINE_PASSED')
      )
        reload();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (privacyDone) return <PrivacyDone kind="member" />;
  if (error instanceof ApiError && (error.status === 401 || error.status === 404))
    return (
      <StatusCard eyebrow="Quyền truy cập" title="Không mở được kèo">
        <p>Nếu bạn là thành viên, hãy mở lại link mời hoặc link khôi phục từ người tổ chức.</p>
        <Link
          className="button"
          href={'/login?next=' + encodeURIComponent(roomUrl + (showExpenses ? '?tab=chi-phi' : ''))}
        >
          Đăng nhập người tổ chức
        </Link>
        <Link className="button secondary" href="/trips">
          Kèo của tôi
        </Link>
      </StatusCard>
    );
  if (!data)
    return (
      <div className="stack">
        <h1>{showExpenses ? 'Chi phí chuyến đi' : 'Tổng quan kèo'}</h1>
        <ResourceState
          loading={loading}
          title={loading ? 'Thông tin chuyến đi' : 'Chưa tải được kèo'}
          description="Kiểm tra kết nối rồi thử lại để tiếp tục kế hoạch của nhóm."
          error={error}
          onRetry={reload}
        />
      </div>
    );

  const { trip, me, members, options, allowedActions } = data;
  const enabled = (action: string) => allowedActions.includes(action);
  const selected = options.find((option) => option.id === trip.finalOptionId);
  const working = busy || loading || Boolean(error);
  const canConfirm =
    trip.confirmDeadline !== null && Date.parse(data.serverTime) < Date.parse(trip.confirmDeadline);

  const recoveryTargets = members.filter((member) => member.canRecover);

  function participate(participation: 'JOINED' | 'WITHDRAWN') {
    void run(async () => {
      await put(endpoint + '/me/participation', { participation });
      return 'Đã cập nhật trạng thái tham gia.';
    });
  }

  return (
    <div
      className="trip-room"
      ref={scope}
      onChangeCapture={(event) => markUnsaved(event.target)}
      onClickCapture={(event) => {
        const button = (event.target as Element).closest('button[type="button"]');
        if (button) markUnsaved(button);
      }}
      onSubmitCapture={(event) => {
        submittedForm.current = event.target as HTMLFormElement;
      }}
    >
      <TripDashboard data={data} showExpenses={showExpenses} busy={working} onReload={reload} />
      <RoomNavigation roomUrl={roomUrl} showExpenses={showExpenses} />
      {!showExpenses && (
        <>
          <TripOverviewProgress data={data} roomUrl={roomUrl} />
          <RoomSections data={data} />
        </>
      )}
      {!showExpenses && <LiveUpdates refresh={reload} blocked={working} scope={scope} />}
      <RefreshNotice loading={loading} error={error} onRetry={reload} />
      <Notice error={notice.error} message={notice.message} />
      {me.recoveryNotice && (
        <section className="notice trip-anchor" id="recovery-notice" tabIndex={-1}>
          <p role="status">
            Người tổ chức đã tạo link khôi phục cho bạn. Các phiên cũ của bạn đã bị thu hồi.
          </p>
          <button
            type="button"
            className="secondary"
            disabled={working}
            onClick={() =>
              void run(async () => {
                await del(endpoint + '/me/recovery-notice');
                return 'Đã đọc thông báo khôi phục.';
              })
            }
          >
            Đã hiểu
          </button>
        </section>
      )}
      {showExpenses ? (
        <TripLedger endpoint={endpoint} memberId={me.id} refreshRoom={reload} />
      ) : (
        <div className="room-grid">
          <div className="stack">
            {selected && (
              <section className="panel result trip-anchor" id="final-plan" tabIndex={-1}>
                <h2>Phương án đã chốt</h2>
                <p>
                  <strong>
                    {selected.title} · {selected.destination}
                  </strong>
                </p>
                <p>
                  {formatDay(selected.startDate)} – {formatDay(selected.endDate)} ·{' '}
                  <span className="ledger-amount">{formatMoney(selected.estCostVnd)}</span>/người
                </p>
                {selected.note && <p>{selected.note}</p>}
                {trip.confirmDeadline && (
                  <p className="muted">Hạn xác nhận {formatInstant(trip.confirmDeadline)} (giờ Việt Nam)</p>
                )}
                <p>
                  Trạng thái của bạn <strong>{participationLabels[me.participation]}</strong>
                </p>
                {enabled('SET_PARTICIPATION') && (
                  <div className="actions">
                    {me.participation !== 'JOINED' && canConfirm && (
                      <button type="button" disabled={working} onClick={() => participate('JOINED')}>
                        Xác nhận đi
                      </button>
                    )}
                    {me.participation !== 'WITHDRAWN' && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={working}
                        onClick={() => participate('WITHDRAWN')}
                      >
                        Rút khỏi chuyến đi
                      </button>
                    )}
                  </div>
                )}
                <TripPlanTools data={data} />
              </section>
            )}
            {selected && (
              <Itinerary
                key={selected.id}
                plan={selected}
                data={data}
                endpoint={endpoint}
                busy={working}
                run={run}
              />
            )}
            {selected && trip.status === 'FINALIZED' && me.participation !== 'WITHDRAWN' && (
              <TripPreparation
                key={JSON.stringify([trip.id, me.id, selected.id])}
                tripName={trip.name}
                storageKey={draftKey(trip.id, me.id, 'preparation-' + selected.id)}
              />
            )}
            {enabled('EDIT_AVAILABILITY') && (
              <section className="panel trip-anchor" id="availability" tabIndex={-1}>
                <h2>Lịch rảnh</h2>
                <AvailabilityForm
                  key={JSON.stringify([me.availableDays, me.budgetVnd])}
                  data={data}
                  endpoint={endpoint}
                  busy={working}
                  run={run}
                />
              </section>
            )}
            {['COLLECTING', 'VOTING'].includes(trip.status) && <GroupAvailability data={data} />}
            {enabled('OPEN_POLL') && (
              <section className="panel trip-anchor" id="open-poll" tabIndex={-1}>
                <h2>Mở bình chọn</h2>
                <OpenPollForm data={data} endpoint={endpoint} busy={working} run={run} />
              </section>
            )}
            {options.length > 0 && (
              <section className="panel trip-anchor" id="poll-options" tabIndex={-1}>
                <h2>{enabled('VOTE') ? 'Bình chọn phương án' : 'Các phương án'}</h2>
                <PollOptions
                  key={JSON.stringify([options.map((o) => o.id), me.ballot])}
                  data={data}
                  endpoint={endpoint}
                  busy={working}
                  run={run}
                />
              </section>
            )}
            {enabled('FINALIZE') && (
              <section className="panel trip-anchor" id="finalize" tabIndex={-1}>
                <h2>Chốt kèo</h2>
                <FinalizeForm key={trip.version} data={data} endpoint={endpoint} busy={working} run={run} />
              </section>
            )}
          </div>
          <aside className="stack">
            {enabled('MANAGE_INVITE') && <InviteShare endpoint={endpoint} disabled={working} />}
            {enabled('RECOVERY_LINK_SELF') && (
              <RecoveryShare endpoint={endpoint} disabled={working} memberId={me.id} />
            )}
            {enabled('RECOVERY_LINK_OTHERS') && recoveryTargets.length > 0 && (
              <RecoveryShare endpoint={endpoint} disabled={working} targets={recoveryTargets} />
            )}
            <TripMembers data={data} endpoint={endpoint} busy={working} run={run} />
            <TripActivity data={data} />
            {(enabled('ADJUST') || enabled('CLOSE_OR_CANCEL')) && (
              <TripManagement data={data} endpoint={endpoint} busy={working} run={run} />
            )}
            {enabled('ANONYMIZE_SELF') && (
              <MyTripData
                data={data}
                endpoint={endpoint}
                busy={working}
                onBusy={setBusy}
                onComplete={() => {
                  try {
                    clearFormDrafts(sessionStorage, draftKey(trip.id, me.id, ''));
                  } catch {
                    /* Lưu trữ đã bị chặn. */
                  }
                  setPrivacyDone(true);
                }}
              />
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
