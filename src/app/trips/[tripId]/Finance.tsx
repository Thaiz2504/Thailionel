'use client';

import { useClipboard } from '../../components/useClipboard.ts';
import { useState } from 'react';
import { put } from '../../../lib/api';
import { formatDay, formatMoney } from '../../../lib/trip-ui';
import { spending } from '../../../lib/spending';
import type { getExpenses } from '../../../server/application/uc12-expenses';
import type { Payout } from '../../../server/application/finance';
import './finance.css';

type Shared = { endpoint: string; busy: boolean; run: (work: () => Promise<string>) => Promise<boolean> };
export function SpendingPanel({
  data,
  endpoint,
  busy,
  run,
}: Shared & { data: Awaited<ReturnType<typeof getExpenses>> }) {
  const [by, setBy] = useState<'spentOn' | 'payerId'>('spentOn');
  const [edit, setEdit] = useState(false);
  const limit = data.spendingLimit ?? null;
  const { total, remaining, rows, peak, state } = spending(data.expenses, limit, by);
  const names = new Map(data.members.map((m) => [m.id, m.displayName]));
  function save(amount: number | null) {
    void run(async () => {
      await put(endpoint + '/budget', { amount, previous: limit });
      return amount ? 'Đã lưu hạn mức.' : 'Đã bỏ hạn mức.';
    }).then((ok) => {
      if (ok) setEdit(false);
    });
  }
  return (
    <section className="panel spending-panel" aria-label="Ngân sách và biểu đồ">
      <div className="budget-column" data-limit={state}>
        <h2>Ngân sách nhóm</h2>
        <p className="spending-sum">{formatMoney(total)}</p>
        {limit && remaining !== null ? (
          <>
            <progress max={limit} value={Math.min(total, limit)} aria-label="Mức sử dụng ngân sách" />
            <p>Hạn mức {formatMoney(limit)}</p>
            <strong role="status">
              {state === 'over'
                ? 'Vượt ' + formatMoney(-remaining)
                : state === 'full'
                  ? 'Đã chạm hạn mức'
                  : (state === 'near' ? 'Sắp chạm hạn mức · ' : '') + 'Còn ' + formatMoney(remaining)}
            </strong>
          </>
        ) : (
          <p className="muted">Tổng chi của nhóm · Chưa đặt hạn mức</p>
        )}
        {data.canBudget &&
          (edit ? (
            <form
              className="finance-form"
              data-unsaved="true"
              onSubmit={(e) => {
                e.preventDefault();
                save(Number(new FormData(e.currentTarget).get('limit')));
              }}
            >
              <label>
                Hạn mức cả chuyến (đ)
                <input
                  name="limit"
                  type="number"
                  inputMode="numeric"
                  required
                  min="1"
                  max="999999999999"
                  defaultValue={limit ?? ''}
                />
              </label>
              <p className="small muted">
                Nhóm sẽ được cảnh báo từ 80% hạn mức. Bạn vẫn có thể ghi khoản chi.
              </p>
              <div>
                <button disabled={busy}>Lưu hạn mức</button>
                <button type="button" className="secondary" disabled={busy} onClick={() => setEdit(false)}>
                  Hủy
                </button>
                {limit && (
                  <button type="button" className="secondary" disabled={busy} onClick={() => save(null)}>
                    Bỏ hạn mức
                  </button>
                )}
              </div>
            </form>
          ) : (
            <button className="secondary budget-open" disabled={busy} onClick={() => setEdit(true)}>
              {limit ? 'Sửa hạn mức' : 'Đặt hạn mức'}
            </button>
          ))}
      </div>
      <div className="chart-column">
        <div className="chart-heading">
          <h3>Chi tiêu</h3>
          <select
            aria-label="Nhóm chi tiêu"
            value={by}
            onChange={(e) => setBy(e.target.value === 'spentOn' ? 'spentOn' : 'payerId')}
          >
            <option value="spentOn">Theo ngày</option>
            <option value="payerId">Theo người trả</option>
          </select>
        </div>
        {rows.length ? (
          <ol className="spending-bars">
            {rows.map(([key, amount]) => (
              <li key={key}>
                <div>
                  <span>{by === 'spentOn' ? formatDay(key) : (names.get(key) ?? 'Thành viên')}</span>
                  <strong>{formatMoney(amount)}</strong>
                </div>
                <span aria-hidden="true">
                  <i style={{ width: (amount / peak) * 100 + '%' }} />
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted">Thêm khoản chi đầu tiên để xem biểu đồ.</p>
        )}
      </div>
    </section>
  );
}

export function PayoutEditor({ details, endpoint, busy, run }: Shared & { details: Payout | null }) {
  const [editing, setEditing] = useState(false);
  function save(value: Payout | null) {
    void run(async () => {
      await put(endpoint + '/me/payout', { details: value });
      return value ? 'Đã lưu thông tin nhận tiền.' : 'Đã xóa thông tin nhận tiền.';
    }).then((ok) => {
      if (ok) setEditing(false);
    });
  }
  return (
    <details className="payout-box">
      <summary>Thông tin nhận tiền của tôi</summary>
      <p className="small muted">
        Chỉ người có thể trả tiền cho bạn trong kèo này mới xem được thông tin đã lưu.
      </p>
      {editing ? (
        <form
          data-unsaved="true"
          className="finance-form"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            save({
              bank: String(fd.get('bank')),
              account: String(fd.get('account')),
              holder: String(fd.get('holder')),
            });
          }}
        >
          <label>
            Ngân hàng
            <input required minLength={2} maxLength={80} name="bank" defaultValue={details?.bank} />
          </label>
          <label>
            Số tài khoản
            <input
              required
              inputMode="numeric"
              pattern="[0-9]{4,30}"
              maxLength={30}
              name="account"
              defaultValue={details?.account}
            />
          </label>
          <label>
            Tên chủ tài khoản
            <input required minLength={2} maxLength={100} name="holder" defaultValue={details?.holder} />
          </label>
          <div>
            <button disabled={busy}>Lưu thông tin</button>
            <button type="button" disabled={busy} className="secondary" onClick={() => setEditing(false)}>
              Hủy
            </button>
          </div>
        </form>
      ) : (
        <>
          {details && (
            <p>
              {details.bank} · •••• {details.account.slice(-4)}
            </p>
          )}
          <button className="secondary" disabled={busy} onClick={() => setEditing(true)}>
            {details ? 'Sửa thông tin' : 'Thêm tài khoản nhận tiền'}
          </button>
          {details && (
            <button className="secondary" disabled={busy} onClick={() => save(null)}>
              Xóa thông tin
            </button>
          )}
        </>
      )}
    </details>
  );
}

export function Recipient({ details }: { details: Payout }) {
  const clipboard = useClipboard(details.account, 'Đã sao chép số tài khoản.');
  return (
    <div className="recipient">
      <strong>{details.bank}</strong>
      <p>{details.holder}</p>
      <b>{details.account}</b>
      <button
        type="button"
        className="secondary"
        disabled={clipboard.pending}
        aria-busy={clipboard.pending}
        onClick={clipboard.copy}
      >
        {clipboard.pending ? 'Đang sao chép…' : 'Sao chép số tài khoản'}
      </button>
      {clipboard.manual && (
        <label>
          Số tài khoản để sao chép
          <input
            ref={clipboard.field}
            readOnly
            value={details.account}
            inputMode="numeric"
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
      <p role="status">{clipboard.message}</p>
      <p className="small">
        Kiểm tra tên người nhận trong ứng dụng ngân hàng. Chỉ ghi nhận sau khi chuyển tiền thành công.
      </p>
    </div>
  );
}
