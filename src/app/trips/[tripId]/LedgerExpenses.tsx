'use client';

import { useRef, useState, type FormEvent } from 'react';
import { del, newIdempotencyKey, patch, post } from '../../../lib/api.ts';
import { formatDay, formatMoney } from '../../../lib/trip-ui.ts';
import {
  expensesCsv,
  expenseSplitPreview,
  filterExpenses,
  sortExpenses,
  totalExpenses,
  type ExpenseSort,
} from '../../../lib/expense-ui.ts';
import { downloadText } from '../../../lib/download.ts';
import { draftKey, draftRequestKey } from '../../../lib/form-draft.ts';
import { DraftNotice, useFormDraft } from '../../components/FormDraft.tsx';
import type { getExpenses } from '../../../server/application/uc12-expenses.ts';
import { Notice } from '../../components/client.tsx';
import TravelIcon from '../../components/TravelIcon.tsx';
import { useListMotion } from '../../components/useListMotion.ts';
import Receipt from './Receipt';
import FilterSummary, { type ActiveFilter } from '../../components/FilterSummary.tsx';

const expenseSortLabels: Record<ExpenseSort, string> = {
  DEFAULT: 'Thứ tự ban đầu',
  DATE_DESC: 'Ngày chi mới nhất',
  DATE_ASC: 'Ngày chi cũ nhất',
  AMOUNT_DESC: 'Số tiền giảm dần',
  AMOUNT_ASC: 'Số tiền tăng dần',
};

type ExpenseData = Awaited<ReturnType<typeof getExpenses>>;
type Expense = ExpenseData['expenses'][number];
type Member = ExpenseData['members'][number];
type Run = (work: () => Promise<string>) => Promise<boolean>;

export default function LedgerExpenses({
  data,
  endpoint,
  me,
  busy,
  run,
}: {
  data: ExpenseData;
  endpoint: string;
  me: string;
  busy: boolean;
  run: Run;
}) {
  const [editor, setEditor] = useState<{ mode: 'create' } | { mode: 'edit' | 'delete'; expense: Expense }>();
  const [query, setQuery] = useState('');
  const [payerId, setPayerId] = useState('');
  const [order, setOrder] = useState<ExpenseSort>('DEFAULT');
  const [exportNotice, setExportNotice] = useState<{ message?: string; error?: unknown }>({});
  const visibleExpenses = sortExpenses(filterExpenses(data.expenses, query, payerId), order);
  const scope = useRef<HTMLElement>(null);
  const captureList = useListMotion(
    scope,
    JSON.stringify([
      query,
      payerId,
      order,
      visibleExpenses.map((e) => e.id),
      editor?.mode,
      editor && 'expense' in editor ? editor.expense.id : null,
    ]),
    '.expense-record',
  );
  const hasFilters = query.trim() !== '' || payerId !== '';
  const payerIds = new Set(data.expenses.map((expense) => expense.payerId));
  const payers = data.members.filter((member) => payerIds.has(member.id) || member.id === payerId);
  const members = new Map(data.members.map((member) => [member.id, member]));
  const name = (id: string) => members.get(id)?.displayName ?? 'Thành viên';
  const close = () => setEditor(undefined);
  const mayChooseMember = data.members.some((member) => member.active && member.participation !== 'PENDING');

  const clearFilters = () => {
    captureList();
    setQuery('');
    setPayerId('');
  };
  const activeFilters: ActiveFilter[] = [];
  if (query.trim())
    activeFilters.push({
      id: 'query',
      label: 'Tìm: “' + query.trim() + '”',
      onRemove: () => {
        captureList();
        setQuery('');
      },
    });
  if (payerId)
    activeFilters.push({
      id: 'payer',
      label: 'Người trả: ' + name(payerId),
      onRemove: () => {
        captureList();
        setPayerId('');
      },
    });
  return (
    <section className="panel expense-workspace" aria-labelledby="expense-title" ref={scope}>
      <div className="expense-heading">
        <h2 id="expense-title">Khoản chi</h2>
        {data.expenses.length > 0 && (
          <div className="expense-total">
            <span>Tổng chi của nhóm</span>
            <strong className="ledger-amount">{formatMoney(totalExpenses(data.expenses))}</strong>
          </div>
        )}
      </div>
      {data.expenses.length > 0 && (
        <>
          <fieldset className="expense-filters" disabled={busy || Boolean(editor)}>
            <legend>Lọc khoản chi</legend>
            <div className="expense-filter-grid">
              <label>
                Tìm theo mô tả
                <input
                  id="expense-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Ăn tối hoặc an toi"
                  aria-controls="expense-results"
                />
              </label>
              <label>
                Người trả
                <select
                  value={payerId}
                  onChange={(event) => {
                    captureList();
                    setPayerId(event.target.value);
                  }}
                  aria-controls="expense-results"
                >
                  <option value="">Tất cả người trả</option>
                  {payers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {memberLabel(member)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Sắp xếp
                <select
                  name="expenseSort"
                  value={order}
                  onChange={(event) => {
                    captureList();
                    setOrder(event.target.value as ExpenseSort);
                  }}
                  aria-controls="expense-results"
                >
                  {Object.entries(expenseSortLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <FilterSummary
              items={activeFilters}
              onReset={clearFilters}
              resetLabel="Xóa bộ lọc khoản chi"
              focusTarget="#expense-search"
              disabled={busy || Boolean(editor)}
            />
          </fieldset>
          {editor && <p className="muted small">Hoàn tất hoặc quay lại từ biểu mẫu để đổi bộ lọc.</p>}
          <div className="expense-filter-summary">
            <p className="muted small" role="status">
              {hasFilters ? (
                <>
                  {visibleExpenses.length} / {data.expenses.length} khoản chi ·{' '}
                  <span className="ledger-amount">{formatMoney(totalExpenses(visibleExpenses))}</span>
                </>
              ) : (
                `${data.expenses.length} khoản chi`
              )}
            </p>
            <button
              type="button"
              className="secondary"
              disabled={busy || Boolean(editor) || visibleExpenses.length === 0}
              onClick={() => {
                try {
                  downloadText(
                    expensesCsv(visibleExpenses, data.members),
                    'chot-keo-khoan-chi.csv',
                    'text/csv;charset=utf-8',
                  );
                  setExportNotice({
                    message: `Đã chuẩn bị CSV gồm ${visibleExpenses.length} khoản chi đang hiển thị.`,
                  });
                } catch (error) {
                  setExportNotice({ error });
                }
              }}
            >
              Xuất kết quả CSV
            </button>
          </div>
        </>
      )}
      <Notice message={exportNotice.message} error={exportNotice.error} />
      {data.canCreate &&
        (editor?.mode === 'create' ? (
          <ExpenseForm data={data} endpoint={endpoint} me={me} busy={busy} run={run} onClose={close} />
        ) : (
          <button
            type="button"
            disabled={busy || !mayChooseMember}
            onClick={() => setEditor({ mode: 'create' })}
          >
            Thêm khoản chi
          </button>
        ))}
      {data.canCreate && !mayChooseMember && (
        <p className="muted">Cần ít nhất một thành viên đã xác nhận tham gia hoặc đã rút.</p>
      )}
      <div id="expense-results" aria-busy={busy}>
        {data.expenses.length === 0 ? (
          <div className="ledger-empty">
            <TravelIcon name="wallet" size={28} />
            <h3>Chưa có khoản chi</h3>
            <p className="muted">Những khoản đã thêm sẽ hiện ở đây để cả nhóm cùng đối chiếu.</p>
          </div>
        ) : visibleExpenses.length === 0 ? (
          <div className="expense-no-results">
            <TravelIcon name="search" size={28} />
            <p className="muted">Không tìm thấy khoản chi phù hợp. Hãy thử mô tả khác hoặc xóa bộ lọc.</p>
            <button
              type="button"
              className="secondary"
              disabled={busy || Boolean(editor)}
              onClick={clearFilters}
            >
              Xem lại mọi khoản chi
            </button>
          </div>
        ) : (
          <ul className="item-list">
            {visibleExpenses.map((expense) => {
              const opened =
                editor?.mode !== 'create' && editor?.expense.id === expense.id ? editor : undefined;
              const changed = opened && opened.expense.version !== expense.version;
              return (
                <li
                  key={expense.id}
                  className="expense-record"
                  data-flip-id={'expense-' + expense.id}
                  data-editor={opened?.mode}
                >
                  <div className="ledger-line">
                    <strong>{expense.description}</strong>
                    <strong className="ledger-amount">{formatMoney(expense.amountVnd)}</strong>
                  </div>
                  <p className="muted small">
                    {formatDay(expense.spentOn)} · {name(expense.payerId)} đã trả ·{' '}
                    {expense.splitMode === 'CUSTOM' ? 'Số tiền riêng' : 'Chia đều'}
                  </p>
                  <details>
                    <summary>Phần chia ({expense.shares.length} người)</summary>
                    <ul className="ledger-parts">
                      {expense.shares.map((share) => (
                        <li key={share.memberId} className="ledger-line">
                          <span>{name(share.memberId)}</span>
                          <span className="ledger-amount">{formatMoney(share.shareVnd)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                  {!opened && (
                    <Receipt
                      key={expense.version}
                      url={endpoint + '/' + expense.id + '/receipt'}
                      version={expense.version}
                      attached={expense.hasReceipt}
                      editable={expense.canEdit && !editor}
                      run={run}
                      busy={busy}
                    />
                  )}
                  {expense.canEdit &&
                    (opened ? (
                      <>
                        {changed && (
                          <div className="notice warning">
                            <p>
                              Khoản chi vừa thay đổi. Số tiền, người trả và phần chia hiện tại đã có ở trên.
                            </p>
                            <button
                              type="button"
                              className="secondary"
                              disabled={busy}
                              onClick={() => setEditor({ mode: opened.mode, expense })}
                            >
                              Dùng bản mới
                            </button>
                          </div>
                        )}
                        {opened.mode === 'edit' ? (
                          <ExpenseForm
                            key={opened.expense.version}
                            data={data}
                            endpoint={endpoint}
                            me={me}
                            expense={opened.expense}
                            busy={busy}
                            blocked={Boolean(changed)}
                            run={run}
                            onClose={close}
                          />
                        ) : (
                          <div className="notice" role="group" aria-label="Xác nhận xóa khoản chi">
                            <p>Xóa khoản chi khỏi danh sách và tính lại số dư của nhóm.</p>
                            <div className="actions">
                              <button
                                type="button"
                                className="danger"
                                disabled={busy || Boolean(changed)}
                                onClick={() =>
                                  void run(async () => {
                                    await del(`${endpoint}/${expense.id}`, {
                                      version: opened.expense.version,
                                    });
                                    return 'Đã xóa khoản chi.';
                                  }).then((done) => {
                                    if (done) close();
                                  })
                                }
                              >
                                Xác nhận xóa
                              </button>
                              <button type="button" className="secondary" disabled={busy} onClick={close}>
                                Quay lại
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="actions">
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => setEditor({ mode: 'edit', expense })}
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => setEditor({ mode: 'delete', expense })}
                        >
                          Xóa
                        </button>
                      </div>
                    ))}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

const memberLabel = (m: Member) =>
  m.displayName + (!m.active ? ' (hồ sơ cũ)' : m.participation === 'WITHDRAWN' ? ' (đã rút)' : '');

function ExpenseForm({
  data,
  endpoint,
  me,
  expense,
  busy,
  blocked = false,
  run,
  onClose,
}: {
  data: ExpenseData;
  endpoint: string;
  me: string;
  expense?: Expense;
  busy: boolean;
  blocked?: boolean;
  run: Run;
  onClose: () => void;
}) {
  const historicalIds = new Set(
    expense ? [expense.payerId, ...expense.shares.map((share) => share.memberId)] : [],
  );
  const eligible = data.members.filter(
    (m) => historicalIds.has(m.id) || (m.active && m.participation !== 'PENDING'),
  );
  const [participants, setParticipants] = useState(() =>
    expense
      ? expense.shares.map((share) => share.memberId)
      : eligible.filter((member) => member.participation === 'JOINED').map((member) => member.id),
  );
  const payer = expense?.payerId ?? (eligible.some((member) => member.id === me) ? me : eligible[0]?.id);
  const [amount, setAmount] = useState(String(expense?.amountVnd ?? ''));
  const [splitMode, setSplitMode] = useState<'EQUAL' | 'CUSTOM'>(expense?.splitMode ?? 'EQUAL');
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(expense?.shares.map((share) => [share.memberId, String(share.shareVnd)]) ?? []),
  );
  const unavailableParticipants = participants.some((id) => !eligible.some((member) => member.id === id));
  const preview = expenseSplitPreview(
    amount,
    participants,
    eligible.map((member) => member.id),
    splitMode,
    customAmounts,
  );
  const [requestSeed, setRequestSeed] = useState(newIdempotencyKey);
  const draft = useFormDraft(
    draftKey(
      endpoint.split('/')[3] ?? endpoint,
      me,
      expense ? `expense:${expense.id}:${expense.version}` : 'expense:new',
    ),
    ['description', 'amountVnd', 'spentOn', 'payerId'],
    { participants, requestSeed, splitMode, customAmounts },
    (saved) => {
      if (typeof saved.extra.requestSeed !== 'string' || !/^[0-9a-f-]{36}$/i.test(saved.extra.requestSeed))
        return false;
      if (
        !Array.isArray(saved.extra.participants) ||
        saved.extra.participants.some((id) => typeof id !== 'string')
      )
        return false;
      if ((saved.extra.participants as string[]).some((id) => !eligible.some((member) => member.id === id)))
        return false;
      if (!eligible.some((member) => member.id === saved.fields.payerId)) return false;
      const mode = saved.extra.splitMode ?? 'EQUAL',
        amounts = saved.extra.customAmounts ?? {};
      if (
        (mode !== 'EQUAL' && mode !== 'CUSTOM') ||
        !amounts ||
        typeof amounts !== 'object' ||
        Array.isArray(amounts) ||
        Object.values(amounts).some((value) => typeof value !== 'string' || value.length > 32)
      )
        return false;
      setParticipants(saved.extra.participants as string[]);
      setRequestSeed(saved.extra.requestSeed);
      setSplitMode(mode);
      setCustomAmounts(
        Object.fromEntries(
          Object.entries(amounts).filter(([id]) => eligible.some((member) => member.id === id)),
        ) as Record<string, string>,
      );
      return true;
    },
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview.valid) return;
    const form = new FormData(event.currentTarget);
    const body = {
      description: String(form.get('description') ?? '')
        .normalize('NFC')
        .trim(),
      amountVnd: Number(form.get('amountVnd')),
      spentOn: String(form.get('spentOn') ?? ''),
      payerId: String(form.get('payerId') ?? ''),
      participantIds: [...participants].sort(),
      ...(splitMode === 'CUSTOM'
        ? { shares: [...preview.shares].sort((a, b) => a.memberId.localeCompare(b.memberId)) }
        : {}),
    };
    const done = await run(async () => {
      if (expense) await patch(`${endpoint}/${expense.id}`, { ...body, version: expense.version });
      else await post(endpoint, body, { idempotencyKey: await draftRequestKey(requestSeed, body) });
      return expense ? 'Đã cập nhật khoản chi.' : 'Đã thêm khoản chi.';
    });
    if (done) {
      draft.clear();
      onClose();
    }
  }

  return (
    <form
      className="ledger-form"
      onSubmit={submit}
      ref={draft.ref}
      onChange={draft.changed}
      aria-label={expense ? 'Sửa khoản chi' : 'Thêm khoản chi'}
    >
      <DraftNotice draft={draft} disabled={busy || blocked} />
      <fieldset disabled={busy || blocked}>
        <label>
          Mô tả
          <input
            name="description"
            required
            maxLength={120}
            defaultValue={expense?.description}
            placeholder="Tiền ăn tối"
          />
        </label>
        <div className="form-grid">
          <label>
            Số tiền (đồng)
            <input
              name="amountVnd"
              type="number"
              inputMode="numeric"
              min={1}
              max={1_000_000_000}
              step={1}
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <label>
            Ngày chi
            <input
              name="spentOn"
              type="date"
              max={data.today}
              required
              defaultValue={expense?.spentOn ?? data.today}
            />
          </label>
        </div>
        <label>
          Người trả
          <select name="payerId" required defaultValue={payer}>
            {eligible.map((member) => (
              <option key={member.id} value={member.id}>
                {memberLabel(member)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cách chia
          <select
            name="splitMode"
            value={splitMode}
            onChange={(event) => {
              const mode = event.target.value as 'EQUAL' | 'CUSTOM';
              if (mode === 'CUSTOM') {
                const equal = expenseSplitPreview(
                  amount,
                  participants,
                  eligible.map((member) => member.id),
                  'EQUAL',
                  {},
                );
                setCustomAmounts(
                  equal.valid
                    ? Object.fromEntries(
                        equal.shares.map((share) => [share.memberId, String(share.shareVnd)]),
                      )
                    : {},
                );
              }
              setSplitMode(mode);
            }}
          >
            <option value="EQUAL">Chia đều</option>
            <option value="CUSTOM">Số tiền riêng cho từng người</option>
          </select>
        </label>
        <fieldset className="option-form ledger-people">
          <legend>Người chịu</legend>
          {eligible.map((member) => (
            <div className="split-person" key={member.id}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={participants.includes(member.id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setParticipants((ids) =>
                      checked ? [...ids, member.id] : ids.filter((id) => id !== member.id),
                    );
                  }}
                />
                {memberLabel(member)}
              </label>
              {splitMode === 'CUSTOM' && participants.includes(member.id) && (
                <label className="small">
                  Số tiền của {member.displayName} (đồng)
                  <input
                    type="number"
                    inputMode="numeric"
                    name={'share-' + member.id}
                    min={0}
                    max={1_000_000_000}
                    step={1}
                    required
                    value={customAmounts[member.id] ?? ''}
                    onChange={(event) =>
                      setCustomAmounts((previous) => ({ ...previous, [member.id]: event.target.value }))
                    }
                  />
                </label>
              )}
            </div>
          ))}
        </fieldset>
        <div className="split-preview" role="group" aria-label="Xem trước phần chia">
          <p className="small" role="status">
            {preview.valid
              ? 'Tổng phần chia đã khớp khoản chi.'
              : participants.length === 0
                ? 'Chọn ít nhất một người chịu.'
                : unavailableParticipants
                  ? 'Danh sách thành viên đã thay đổi. Quay lại rồi mở lại biểu mẫu để chọn người chịu.'
                  : !amount ||
                      !Number.isInteger(Number(amount)) ||
                      Number(amount) < 1 ||
                      Number(amount) > 1_000_000_000
                    ? 'Nhập số tiền khoản chi hợp lệ để xem phần chia.'
                    : splitMode === 'CUSTOM' && preview.differenceVnd !== null && preview.differenceVnd !== 0
                      ? `Phần chia ${preview.differenceVnd > 0 ? 'còn thiếu' : 'vượt'} ${formatMoney(Math.abs(preview.differenceVnd))}.`
                      : 'Nhập số tiền nguyên từ 0 đến 1 tỷ đồng cho từng người đã chọn.'}
          </p>
          {preview.valid && (
            <ul className="ledger-parts">
              {preview.shares.map((share) => (
                <li key={share.memberId} className="ledger-line">
                  <span>
                    {data.members.find((member) => member.id === share.memberId)?.displayName ?? 'Thành viên'}
                  </span>
                  <strong className="ledger-amount">{formatMoney(share.shareVnd)}</strong>
                </li>
              ))}
            </ul>
          )}
          {splitMode === 'EQUAL' && (
            <p className="small muted">Đồng dư được chia theo thứ tự vào nhóm, giống cách tính khi lưu.</p>
          )}
        </div>
      </fieldset>
      <div className="actions">
        <button disabled={busy || blocked || !preview.valid} type="submit">
          {expense ? 'Lưu thay đổi' : 'Lưu khoản chi'}
        </button>
        <button disabled={busy} type="button" className="secondary" onClick={onClose}>
          Quay lại
        </button>
      </div>
    </form>
  );
}
