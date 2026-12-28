'use client';

import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../lib/api.ts';
import type { getExpenses } from '../../../server/application/uc12-expenses.ts';
import type { getBalances } from '../../../server/application/uc13-balances.ts';
import { Notice, useResource } from '../../components/client.tsx';
import LedgerExpenses from './LedgerExpenses.tsx';
import LedgerBalances from './LedgerBalances.tsx';
import { SpendingPanel } from './Finance';
import LiveUpdates, { markUnsaved } from '../../components/LiveUpdates.tsx';
import ResourceState from '../../components/ResourceState.tsx';
import RefreshNotice from '../../components/RefreshNotice.tsx';

const refreshOn = new Set([
  'ERR_VERSION',
  'ERR_STATE',
  'ERR_NOT_FOUND',
  'ERR_OVER_BALANCE',
  'ERR_MEMBER_INACTIVE',
  'ERR_FORBIDDEN',
]);

export default function TripLedger({
  endpoint,
  memberId,
  refreshRoom,
}: {
  endpoint: string;
  memberId: string;
  refreshRoom: () => void;
}) {
  const expenses = useResource<Awaited<ReturnType<typeof getExpenses>>>(endpoint + '/expenses');
  const balances = useResource<Awaited<ReturnType<typeof getBalances>>>(endpoint + '/balances');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ message?: string; error?: unknown }>({});
  const feedback = useRef<HTMLDivElement>(null);
  const submitting = useRef(false);
  const scope = useRef<HTMLElement>(null);
  const submittedForm = useRef<HTMLFormElement | null>(null);
  const working = saving || expenses.loading || balances.loading;
  const initialLoading = (expenses.loading && !expenses.data) || (balances.loading && !balances.data);
  const loadError = expenses.error || balances.error;
  const initialError = !initialLoading && !expenses.data && !balances.data && Boolean(loadError);
  const expired = [expenses.error, balances.error].some(
    (error) => error instanceof ApiError && (error.status === 401 || error.status === 404),
  );
  const refresh = () => {
    refreshRoom();
    expenses.reload();
    balances.reload();
  };
  useEffect(() => {
    if (notice.error) feedback.current?.focus();
  }, [notice.error]);

  async function run(work: () => Promise<string>): Promise<boolean> {
    if (working || loadError || submitting.current) return false;
    submitting.current = true;
    setSaving(true);
    setNotice({});
    try {
      setNotice({ message: await work() });
      if (submittedForm.current) delete submittedForm.current.dataset.unsaved;
      submittedForm.current = null;
      refresh();
      return true;
    } catch (error) {
      setNotice({ error });
      if (error instanceof ApiError && refreshOn.has(error.code)) refresh();
      return false;
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <section
      className="stack trip-ledger"
      aria-label="Chi phí kèo"
      ref={scope}
      onChangeCapture={(event) => markUnsaved(event.target)}
      onSubmitCapture={(event) => {
        submittedForm.current = event.target as HTMLFormElement;
      }}
    >
      <div className="ledger-page-heading">
        <h2>Chi phí chuyến đi</h2>
        <p className="muted">Ghi lại khoản chi, đối chiếu phần chia và xác nhận các khoản đã nhận.</p>
      </div>
      <div className="ledger-toolbar">
        <LiveUpdates refresh={refresh} blocked={working || expired} scope={scope} />
        <button type="button" className="secondary" disabled={working} onClick={refresh}>
          Làm mới chi phí
        </button>
        {!expired && balances.data && !balances.error && (
          <a className="ledger-jump" href="#my-payments">
            Số dư và chuyển tiền <span aria-hidden="true">↓</span>
          </a>
        )}
      </div>
      <div className="ledger-feedback" ref={feedback} tabIndex={-1}>
        <Notice message={notice.message} error={notice.error} />
      </div>
      {initialLoading && (
        <ResourceState
          loading
          title="Sổ chi phí của nhóm"
          description="Đang tải khoản chi và số dư."
          onRetry={refresh}
        />
      )}
      {initialError && (
        <ResourceState
          loading={false}
          title="Chưa tải được chi phí"
          description="Kiểm tra kết nối rồi thử lại để đối chiếu khoản chi và số dư."
          error={loadError}
          onRetry={refresh}
        />
      )}
      {!initialLoading && !initialError && !expired && (
        <RefreshNotice loading={working && !saving} error={loadError} onRetry={refresh} />
      )}
      {!initialError && expired && <Notice error={loadError} />}
      {!expired && expenses.data && (
        <SpendingPanel
          key={expenses.data.spendingLimit ?? 'none'}
          data={expenses.data}
          busy={working || Boolean(loadError)}
          run={run}
          endpoint={endpoint}
        />
      )}
      {!expired && (
        <div className="room-grid ledger-grid">
          {expenses.data && (
            <LedgerExpenses
              data={expenses.data}
              endpoint={endpoint + '/expenses'}
              me={memberId}
              busy={working || Boolean(loadError)}
              run={run}
            />
          )}
          {balances.data && (
            <LedgerBalances
              data={balances.data}
              endpoint={endpoint + '/settlements'}
              me={memberId}
              busy={working || Boolean(loadError)}
              run={run}
            />
          )}
        </div>
      )}
    </section>
  );
}
