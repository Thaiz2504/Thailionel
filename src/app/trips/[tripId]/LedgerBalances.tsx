'use client';

import { useRef, useState, type FormEvent } from 'react';
import { post } from '../../../lib/api.ts';
import { PayoutEditor, Recipient } from './Finance';
import { formatInstant, formatMoney } from '../../../lib/trip-ui.ts';
import type { getBalances } from '../../../server/application/uc13-balances.ts';
import { useRequestKey } from '../../components/client.tsx';
import {
  filterPaymentHistory,
  filterPending,
  paymentAttention,
  type HistoryStatus,
  type PendingScope,
} from '../../../lib/payment-ui.ts';

type BalanceData = Awaited<ReturnType<typeof getBalances>>;
type Destination = BalanceData['destinations'][number];
type Settlement = BalanceData['settlements'][number];
type Run = (work: () => Promise<string>) => Promise<boolean>;

const settlementLabels: Record<Settlement['status'], string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã nhận',
  REJECTED: 'Chưa nhận',
  CANCELLED: 'Đã hủy',
};
const actions = { confirm: 'Đã nhận', reject: 'Chưa nhận', cancel: 'Hủy ghi nhận' } as const;
const messages = {
  confirm: 'Đã xác nhận nhận tiền.',
  reject: 'Đã báo chưa nhận được tiền.',
  cancel: 'Đã hủy ghi nhận.',
} as const;

export default function LedgerBalances({
  data,
  endpoint,
  me,
  busy,
  run,
}: {
  data: BalanceData;
  endpoint: string;
  me: string;
  busy: boolean;
  run: Run;
}) {
  const [draft, setDraft] = useState<{ toId: string; amountVnd?: number }>();
  const paymentHeading = useRef<HTMLHeadingElement>(null);
  const pendingHeading = useRef<HTMLHeadingElement>(null);
  const [pendingScope, setPendingScope] = useState<PendingScope>('mine');
  const [historyStatus, setHistoryStatus] = useState<HistoryStatus>('ALL');
  const [onlyMyHistory, setOnlyMyHistory] = useState(true);
  const names = new Map(data.balances.map((balance) => [balance.memberId, balance.displayName]));
  const name = (id: string) => names.get(id) ?? 'Thành viên';
  const label = (item: Pick<Settlement, 'fromId' | 'toId'>) => `${name(item.fromId)} → ${name(item.toId)}`;
  const pending = data.settlements.filter((item) => item.status === 'PENDING');
  const past = data.settlements.filter((item) => item.status !== 'PENDING');
  const shownPending = filterPending(data.settlements, me, pendingScope);
  const shownHistory = filterPaymentHistory(data.settlements, me, historyStatus, onlyMyHistory);
  const attention = paymentAttention(data.settlements, me);
  const acceptDraft = draft && data.destinations.some((destination) => destination.toId === draft.toId);

  function resolve(id: string, action: keyof typeof actions) {
    void run(async () => {
      await post(`${endpoint}/${id}/${action}`);
      return messages[action];
    });
  }

  return (
    <div className="stack">
      <section
        className="panel payment-attention trip-anchor"
        id="my-payments"
        aria-labelledby="my-payments-title"
        tabIndex={-1}
      >
        <h2 id="my-payments-title">Số dư của bạn</h2>
        <div className="payment-metrics">
          <div
            className="personal-net"
            data-net={data.mine.netVnd === 0 ? 'balanced' : data.mine.netVnd > 0 ? 'receive' : 'owe'}
          >
            {data.mine.netVnd !== 0 && <span>{data.mine.netVnd > 0 ? 'Được nhận' : 'Còn nợ'}</span>}
            <strong className="ledger-amount">
              {data.mine.netVnd === 0 ? 'Cân bằng' : formatMoney(Math.abs(data.mine.netVnd))}
            </strong>
          </div>
          <div>
            <span>Chờ bạn xác nhận</span>
            <strong>{attention.incomingCount} khoản</strong>
            <small className="ledger-amount">{formatMoney(attention.incomingVnd)}</small>
          </div>
          <div>
            <span>Chờ người nhận</span>
            <strong>{attention.outgoingCount} khoản</strong>
            <small className="ledger-amount">{formatMoney(attention.outgoingVnd)}</small>
          </div>
        </div>
        <p className="small muted">
          Số dư tính từ khoản chi và các lần chuyển đã xác nhận. Khoản chờ chưa làm thay đổi số dư.
        </p>
        {attention.incomingCount > 0 && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setPendingScope('respond');
              pendingHeading.current?.focus();
            }}
          >
            Xem khoản cần xác nhận
          </button>
        )}
      </section>
      <section className="panel" aria-labelledby="balance-title">
        <h2 id="balance-title">Số dư của nhóm</h2>
        {data.suggestions.length === 0 && (
          <p className="notice">
            {pending.length > 0
              ? 'Số dư hiện tại cân bằng, vẫn còn khoản chờ xử lý.'
              : 'Số dư của nhóm đã cân bằng.'}
          </p>
        )}
        <ul className="item-list">
          {data.balances.map((item) => (
            <li className="ledger-line" key={item.memberId}>
              <span>
                {item.displayName}
                {item.memberId === me && ' (bạn)'}
              </span>
              <span className="ledger-balance-value">
                {item.netVnd === 0 ? (
                  'Cân bằng'
                ) : (
                  <>
                    <span>{item.netVnd > 0 ? 'Được nhận' : 'Còn nợ'}</span>{' '}
                    <strong className="ledger-amount">{formatMoney(Math.abs(item.netVnd))}</strong>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
        <details className="ledger-details">
          <summary>Cách tính số dư của tôi</summary>
          <dl className="privacy-data">
            <dt>Đã trả hộ</dt>
            <dd className="ledger-amount">{formatMoney(data.mine.paidVnd)}</dd>
            <dt>Phần phải chịu</dt>
            <dd className="ledger-amount">{formatMoney(data.mine.shareVnd)}</dd>
            <dt>Đã chuyển</dt>
            <dd className="ledger-amount">{formatMoney(data.mine.sentVnd)}</dd>
            <dt>Đã nhận</dt>
            <dd className="ledger-amount">{formatMoney(data.mine.receivedVnd)}</dd>
          </dl>
        </details>
        {(data.canSetPayout || data.myPayout) && (
          <PayoutEditor
            details={data.myPayout}
            endpoint={endpoint.replace(/\/settlements$/, '')}
            busy={busy}
            run={run}
          />
        )}
      </section>
      {data.suggestions.length > 0 && (
        <section className="panel" aria-labelledby="suggestion-title">
          <h2 id="suggestion-title">Gợi ý trả tiền</h2>
          {pending.length > 0 && <p className="muted">Kiểm tra các khoản đang chờ trước khi chuyển thêm.</p>}
          <ul className="item-list">
            {data.suggestions.map((item) => (
              <li key={item.fromId + item.toId}>
                <div className="ledger-line">
                  <span>{label(item)}</span>
                  <strong className="ledger-amount">{formatMoney(item.amountVnd)}</strong>
                </div>
                {!item.active && (
                  <p className="small muted">
                    Gợi ý có hồ sơ đã ngừng hoạt động. Không thể ghi nhận trên hệ thống.
                  </p>
                )}
                {item.fromId === me && item.maxRecordableVnd > 0 && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      setDraft({
                        toId: item.toId,
                        amountVnd: Math.min(item.amountVnd, item.maxRecordableVnd),
                      });
                      paymentHeading.current?.focus();
                    }}
                  >
                    Chọn khoản này
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel" aria-labelledby="payment-title">
        <h2 id="payment-title" ref={paymentHeading} tabIndex={-1}>
          Ghi nhận chuyển tiền
        </h2>
        {data.destinations.length > 0 &&
          (acceptDraft ? (
            <SettlementForm
              key={`${draft.toId}:${draft.amountVnd ?? ''}`}
              initial={draft}
              destinations={data.destinations}
              name={name}
              endpoint={endpoint}
              busy={busy}
              run={run}
              onClose={() => setDraft(undefined)}
            />
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setDraft({ toId: data.destinations[0]!.toId })}
            >
              Ghi nhận khoản chuyển
            </button>
          ))}
        {pending.length === 0 ? (
          <p className="muted">Không có khoản chờ xác nhận.</p>
        ) : (
          <>
            <h3 id="pending-payments" ref={pendingHeading} tabIndex={-1} className="trip-anchor">
              Khoản đang chờ
            </h3>
            <p className="muted">Khoản đang chờ được tính vào số dư sau khi người nhận xác nhận.</p>
            <div className="pending-filters" role="group" aria-label="Lọc khoản chuyển đang chờ">
              {(
                [
                  ['mine', 'Liên quan đến tôi'],
                  ['respond', 'Cần tôi xác nhận'],
                  ['all', 'Tất cả'],
                ] as const
              ).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className="secondary"
                  aria-pressed={pendingScope === value}
                  aria-controls="pending-results"
                  onClick={() => setPendingScope(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="small muted" role="status">
              Hiển thị {shownPending.length}/{pending.length} khoản đang chờ
            </p>
            <ul className="item-list" id="pending-results">
              {shownPending.map((item) => (
                <li key={item.id} data-action-needed={item.canRespond}>
                  <div className="ledger-line">
                    <span>{label(item)}</span>
                    <strong className="ledger-amount">{formatMoney(item.amountVnd)}</strong>
                  </div>
                  <p className="small muted">{formatInstant(item.createdAt)} · Chờ xác nhận</p>
                  {item.canRespond && (
                    <div className="actions settlement-response">
                      <button type="button" disabled={busy} onClick={() => resolve(item.id, 'confirm')}>
                        {actions.confirm}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => resolve(item.id, 'reject')}
                      >
                        {actions.reject}
                      </button>
                    </div>
                  )}
                  {item.canCancel && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => resolve(item.id, 'cancel')}
                    >
                      {actions.cancel}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {shownPending.length === 0 && (
              <p className="small muted">
                Không có khoản chờ phù hợp với bộ lọc này. Chọn Tất cả để xem các khoản của nhóm.
              </p>
            )}
          </>
        )}
        {past.length > 0 && (
          <details className="ledger-details">
            <summary>Lịch sử chuyển tiền ({past.length})</summary>
            <label>
              Trạng thái lịch sử
              <select
                value={historyStatus}
                onChange={(event) => setHistoryStatus(event.target.value as HistoryStatus)}
                aria-controls="payment-history"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="CONFIRMED">Đã nhận</option>
                <option value="REJECTED">Chưa nhận</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={onlyMyHistory}
                onChange={(event) => setOnlyMyHistory(event.target.checked)}
                aria-controls="payment-history"
              />
              Chỉ khoản liên quan đến tôi
            </label>
            <p className="small muted" role="status">
              Hiển thị {shownHistory.length}/{past.length} khoản trong lịch sử
            </p>
            <ul className="item-list" id="payment-history">
              {shownHistory.map((item) => (
                <li key={item.id}>
                  <div className="ledger-line">
                    <span>{label(item)}</span>
                    <strong className="ledger-amount">{formatMoney(item.amountVnd)}</strong>
                  </div>
                  <p className="muted small">
                    {settlementLabels[item.status]} · {formatInstant(item.resolvedAt ?? item.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
            {shownHistory.length === 0 && (
              <p className="small muted">
                Không có khoản phù hợp. Thử trạng thái khác hoặc bỏ lọc khoản của tôi.
              </p>
            )}
          </details>
        )}
      </section>
    </div>
  );
}

function SettlementForm({
  initial,
  destinations,
  endpoint,
  name,
  busy,
  run,
  onClose,
}: {
  initial: { toId: string; amountVnd?: number };
  destinations: Destination[];
  endpoint: string;
  name: (id: string) => string;
  busy: boolean;
  run: Run;
  onClose: () => void;
}) {
  const [toId, setToId] = useState(initial.toId);
  const selected = destinations.find((destination) => destination.toId === toId) ?? destinations[0]!;
  const makeKey = useRequestKey();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { toId: selected.toId, amountVnd: Number(form.get('amountVnd')) };
    const done = await run(async () => {
      await post(endpoint, body, { idempotencyKey: makeKey(body) });
      return 'Đã ghi nhận. Người nhận cần xác nhận khoản chuyển.';
    });
    if (done) onClose();
  }

  return (
    <form className="ledger-form" onSubmit={submit} aria-label="Ghi nhận khoản chuyển">
      <p className="muted">Chỉ gửi ghi nhận sau khi bạn đã chuyển tiền bên ngoài Chốt Kèo.</p>
      <label>
        Người nhận
        <select disabled={busy} value={selected.toId} onChange={(event) => setToId(event.target.value)}>
          {destinations.map((destination) => (
            <option value={destination.toId} key={destination.toId}>
              {name(destination.toId)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Số tiền đã chuyển (đồng)
        <input
          key={selected.toId}
          type="number"
          name="amountVnd"
          inputMode="numeric"
          min={1}
          max={selected.maxVnd}
          step={1}
          required
          disabled={busy}
          defaultValue={
            selected.toId === initial.toId && initial.amountVnd !== undefined
              ? Math.min(initial.amountVnd, selected.maxVnd)
              : undefined
          }
        />
      </label>
      {selected.payout && (
        <Recipient key={selected.toId + selected.payout.account} details={selected.payout} />
      )}
      <p className="muted small">Có thể ghi nhận tối đa {formatMoney(selected.maxVnd)}.</p>
      <div className="actions">
        <button type="submit" disabled={busy}>
          Tôi đã chuyển
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onClose}>
          Quay lại
        </button>
      </div>
    </form>
  );
}
