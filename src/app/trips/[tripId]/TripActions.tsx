'use client';

import { useState, type FormEvent } from 'react';
import { ApiError, post, put } from '../../../lib/api.ts';
import {
  deadlineInput,
  enumerateDays,
  formatDay,
  formatInstant,
  formatMoney,
  formatWeekday,
  isWeekend,
  vnDeadline,
  type TripOverview,
} from '../../../lib/trip-ui.ts';
import DateSuggestions from './DateSuggestions.tsx';
import PollOptionFit from './PollOptionFit.tsx';
import PollResultBar from './PollResultBar.tsx';
import { draftKey } from '../../../lib/form-draft.ts';
import { DraftNotice, useFormDraft } from '../../components/FormDraft.tsx';

export type RunAction = (work: () => Promise<string>) => Promise<void>;

type ActionProps = { data: TripOverview; endpoint: string; busy: boolean; run: RunAction };

export function AvailabilityForm({ data, endpoint, busy, run }: ActionProps) {
  const [days, setDays] = useState(data.me.availableDays);
  const counts = new Map(data.availabilityByDay.map(({ day, count }) => [day, count]));
  const range = enumerateDays(data.trip.windowStart, data.trip.windowEnd);
  const weekends = range.filter(isWeekend);
  const draft = useFormDraft(
    draftKey(data.trip.id, data.me.id, 'availability'),
    ['budget'],
    { days },
    (saved) => {
      if (
        !Array.isArray(saved.extra.days) ||
        saved.extra.days.some((day) => typeof day !== 'string' || !range.includes(day))
      )
        return false;
      setDays([...new Set(saved.extra.days as string[])]);
      return true;
    },
  );
  function chooseDays(next: string[]) {
    setDays(next);
    draft.changed();
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const budget = new FormData(event.currentTarget).get('budget');
    void run(async () => {
      await put(endpoint + '/me/availability', { days, budgetVnd: budget ? Number(budget) : null });
      draft.clear();
      return 'Đã lưu lịch rảnh và ngân sách.';
    });
  }

  return (
    <form onSubmit={save} ref={draft.ref} onChange={draft.changed}>
      <DraftNotice draft={draft} disabled={busy} />
      <fieldset disabled={busy} aria-label="Khai lịch rảnh và ngân sách">
        <p className="small muted" id="availability-help">
          Chọn những ngày bạn có thể đi. Chọn nhanh sẽ thay toàn bộ lựa chọn hiện tại; bấm Lưu lịch rảnh để
          xác nhận.
        </p>
        <div className="actions" role="group" aria-label="Chọn nhanh ngày rảnh">
          <button type="button" className="secondary" onClick={() => chooseDays(range)}>
            Chọn tất cả
          </button>
          <button
            type="button"
            className="secondary"
            disabled={weekends.length === 0}
            onClick={() => chooseDays(weekends)}
          >
            Chỉ cuối tuần
          </button>
          <button
            type="button"
            className="secondary"
            disabled={days.length === 0}
            onClick={() => chooseDays([])}
          >
            Bỏ chọn tất cả
          </button>
        </div>
        <p className="small" role="status">
          Đã chọn{' '}
          <strong>
            {days.length} / {range.length}
          </strong>{' '}
          ngày
        </p>
        <div
          className="day-grid"
          role="group"
          aria-label="Các ngày trong khung chuyến đi"
          aria-describedby="availability-help"
        >
          {range.map((day) => (
            <button
              type="button"
              key={day}
              className="date-button secondary"
              disabled={busy}
              aria-pressed={days.includes(day)}
              onClick={() => chooseDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day])}
            >
              <span>{formatWeekday(day)}</span>
              <strong>{formatDay(day)}</strong>
              <span>{counts.get(day) ?? 0} người rảnh</span>
            </button>
          ))}
        </div>
        <label>
          Ngân sách của bạn (đồng)
          <input
            name="budget"
            type="number"
            inputMode="numeric"
            min={1}
            max={1_000_000_000}
            step={1}
            defaultValue={data.me.budgetVnd ?? ''}
          />
        </label>
        <p className="small muted">Có thể để trống. Chỉ bạn và người tổ chức thấy số tiền này.</p>
        <button type="submit" disabled={busy}>
          Lưu lịch rảnh
        </button>
      </fieldset>
    </form>
  );
}

export function OpenPollForm({ data, endpoint, busy, run }: ActionProps) {
  const [optionCount, setOptionCount] = useState(2);
  const { windowStart, windowEnd } = data.trip;
  const [starts, setStarts] = useState([windowStart, windowStart, windowStart]);
  const fields = [
    'deadline',
    ...Array.from({ length: 3 }, (_, i) =>
      ['title-', 'destination-', 'start-', 'end-', 'cost-', 'note-'].map((prefix) => prefix + i),
    ).flat(),
  ];
  const draft = useFormDraft(
    draftKey(data.trip.id, data.me.id, 'poll'),
    fields,
    { optionCount, starts },
    (saved) => {
      if (saved.extra.optionCount !== 2 && saved.extra.optionCount !== 3) return false;
      if (
        !Array.isArray(saved.extra.starts) ||
        saved.extra.starts.length !== 3 ||
        saved.extra.starts.some(
          (day) => typeof day !== 'string' || (day !== '' && (day < windowStart || day > windowEnd)),
        )
      )
        return false;
      setOptionCount(saved.extra.optionCount);
      setStarts(saved.extra.starts as string[]);
      return true;
    },
  );

  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '');
    const options = Array.from({ length: optionCount }, (_, i) => ({
      title: value('title-' + i),
      destination: value('destination-' + i),
      startDate: value('start-' + i),
      endDate: value('end-' + i),
      estCostVnd: Number(value('cost-' + i)),
      note: value('note-' + i),
    }));
    void run(async () => {
      const result = await post<{ warnings: string[] }>(endpoint + '/poll', {
        options,
        voteDeadline: vnDeadline(value('deadline')),
      });
      draft.clear();
      return result.warnings.includes('NO_AVAILABILITY')
        ? 'Đã mở bình chọn. Hiện chưa ai khai ngày rảnh.'
        : 'Đã mở bình chọn.';
    });
  }

  function applyDates(index: number, start: string, end: string) {
    const form = draft.ref.current;
    const endField = form?.elements.namedItem('end-' + index);
    if (!form || busy || !(endField instanceof HTMLInputElement)) return;
    endField.value = end;
    form.dataset.unsaved = 'true';
    setStarts((previous) => previous.map((date, i) => (i === index ? start : date)));
    draft.changed();
  }

  return (
    <>
      {data.suggestedDates && (
        <DateSuggestions data={data} optionCount={optionCount} busy={busy} applyDates={applyDates} />
      )}
      <form onSubmit={open} ref={draft.ref} onChange={draft.changed}>
        <DraftNotice draft={draft} disabled={busy} />
        <fieldset disabled={busy} aria-label="Thiết lập bình chọn">
          <p className="muted">Đưa ra 2–3 phương án để nhóm bình chọn.</p>
          {Array.from({ length: optionCount }, (_, i) => (
            <fieldset key={i} className="option-form">
              <legend>Phương án {i + 1}</legend>
              <div className="form-grid">
                <label>
                  Tên phương án
                  <input name={'title-' + i} maxLength={80} required />
                </label>
                <label>
                  Điểm đến
                  <input name={'destination-' + i} maxLength={120} required />
                </label>
                <label>
                  Từ ngày
                  <input
                    type="date"
                    name={'start-' + i}
                    min={windowStart}
                    max={windowEnd}
                    value={starts[i]}
                    onChange={(event) =>
                      setStarts((previous) =>
                        previous.map((day, index) => (index === i ? event.target.value : day)),
                      )
                    }
                    required
                  />
                </label>
                <label>
                  Đến ngày
                  <input
                    type="date"
                    name={'end-' + i}
                    min={starts[i] || windowStart}
                    max={windowEnd}
                    defaultValue={windowStart}
                    required
                  />
                </label>
                <label>
                  Chi phí dự kiến/người (đồng)
                  <input
                    type="number"
                    inputMode="numeric"
                    name={'cost-' + i}
                    min={0}
                    max={1_000_000_000}
                    defaultValue={0}
                    required
                  />
                </label>
                <label>
                  Ghi chú
                  <input name={'note-' + i} maxLength={500} />
                </label>
              </div>
            </fieldset>
          ))}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => {
              setOptionCount((n) => (n === 2 ? 3 : 2));
              draft.changed();
            }}
          >
            {optionCount === 2 ? 'Thêm phương án thứ ba' : 'Bỏ phương án thứ ba'}
          </button>
          <label>
            Hạn bình chọn (giờ Việt Nam)
            <input
              type="datetime-local"
              name="deadline"
              defaultValue={deadlineInput(data.serverTime)}
              required
            />
          </label>
          <p className="muted small">Hạn cách thời điểm mở từ 10 phút đến 30 ngày.</p>
          <button type="submit" disabled={busy}>
            Mở bình chọn
          </button>
        </fieldset>
      </form>
    </>
  );
}

export function PollOptions({ data, endpoint, busy, run }: ActionProps) {
  const canVote = data.allowedActions.includes('VOTE');
  const [selected, setSelected] = useState(data.me.ballot?.optionIds ?? []);
  const [none, setNone] = useState(data.me.ballot?.noneOfThem ?? false);

  function cast(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      await put(endpoint + '/me/ballot', { optionIds: none ? [] : selected, noneOfThem: none });
      return 'Đã lưu phiếu của bạn.';
    });
  }

  return (
    <form onSubmit={cast} className="poll-ballot-form">
      {data.trip.voteDeadline && (
        <p className="muted">Hạn bình chọn {formatInstant(data.trip.voteDeadline)} (giờ Việt Nam)</p>
      )}
      {canVote && <p className="small muted">Bạn có thể chọn nhiều phương án phù hợp.</p>}
      {data.me.ballot && (
        <p className="poll-saved-note">
          {data.me.ballot.noneOfThem
            ? 'Bạn đã lưu lựa chọn không đi được phương án nào.'
            : `Bạn đã lưu ${data.me.ballot.optionIds.length} phương án.`}
          {canVote && ' Thay đổi bên dưới chỉ được ghi nhận sau khi bấm Lưu phiếu.'}
        </p>
      )}
      <p className="small muted">
        Đối chiếu bên dưới dùng lịch rảnh và ngân sách bạn đã lưu. Bạn vẫn có thể chọn phương án dù chưa trùng
        lịch hoặc vượt ngân sách.
      </p>
      <ul className="item-list">
        {data.options.map((option, index) => (
          <li
            key={option.id}
            className="option-card"
            data-selected={canVote && !none && selected.includes(option.id)}
          >
            <p className="poll-option-index">Phương án {index + 1}</p>
            {canVote ? (
              <label className="check option-choice">
                <input
                  type="checkbox"
                  checked={selected.includes(option.id)}
                  disabled={none || busy}
                  onChange={() =>
                    setSelected((prev) =>
                      prev.includes(option.id) ? prev.filter((id) => id !== option.id) : [...prev, option.id],
                    )
                  }
                />
                {option.title}
              </label>
            ) : (
              <strong>{option.title}</strong>
            )}
            <dl className="poll-option-facts">
              <div>
                <dt>Điểm đến</dt>
                <dd>{option.destination}</dd>
              </div>
              <div>
                <dt>Thời gian</dt>
                <dd>
                  {formatDay(option.startDate)} – {formatDay(option.endDate)}
                </dd>
              </div>
              <div>
                <dt>Dự trù mỗi người</dt>
                <dd className="poll-option-price">{formatMoney(option.estCostVnd)}</dd>
              </div>
            </dl>
            {data.tally && (
              <PollResultBar
                count={data.tally.perOption[option.id] ?? 0}
                total={data.tally.total}
                title={option.title}
              />
            )}
            {option.note && <p>{option.note}</p>}
            <PollOptionFit option={option} me={data.me} />
          </li>
        ))}
      </ul>
      {data.tally && (
        <p className="muted small">
          {data.tally.total} người đã bình chọn · {data.tally.none} người chọn không đi được phương án nào.
          Mỗi người có thể chọn nhiều phương án.
        </p>
      )}
      {canVote && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={none}
              disabled={busy}
              onChange={(e) => {
                setNone(e.target.checked);
                if (e.target.checked) setSelected([]);
              }}
            />{' '}
            Tôi không đi được phương án nào.
          </label>
          <div className="poll-ballot-actions">
            <p className="small muted" role="status">
              {none
                ? 'Bạn chọn không đi được phương án nào.'
                : `Đã chọn ${selected.length}/${data.options.length} phương án.`}{' '}
              Bấm Lưu phiếu để xác nhận.
            </p>
            <button type="submit" disabled={busy || (!none && selected.length === 0)}>
              Lưu phiếu
            </button>
          </div>
        </>
      )}
    </form>
  );
}

type Reason = 'EARLY' | 'NOT_TOP';
type FinalizeBody = { optionId: string; confirmDeadline: string; confirm?: Reason[] };

export function FinalizeForm({ data, endpoint, busy, run }: ActionProps) {
  const [pending, setPending] = useState<{ body: FinalizeBody; reasons: Reason[] } | null>(null);

  function finalize(body: FinalizeBody) {
    void run(async () => {
      try {
        await post(endpoint + '/finalize', body);
        setPending(null);
        return 'Đã chốt phương án. Các thành viên có thể xác nhận tham gia.';
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.code === 'ERR_CONFIRM_REQUIRED' &&
          Array.isArray(error.details?.reasons)
        ) {
          const reasons = error.details.reasons.filter((v): v is Reason => v === 'EARLY' || v === 'NOT_TOP');
          if (reasons.length) {
            setPending({ body, reasons });
            return '';
          }
        }
        throw error;
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    finalize({
      optionId: String(fields.get('option')),
      confirmDeadline: vnDeadline(String(fields.get('deadline'))),
    });
  }

  return (
    <>
      <form onSubmit={submit}>
        <fieldset disabled={busy || pending !== null}>
          <label>
            Phương án chốt
            <select name="option" defaultValue="" required>
              <option value="" disabled>
                Chọn phương án
              </option>
              {data.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title} · {option.destination}
                </option>
              ))}
            </select>
          </label>
          <label>
            Hạn xác nhận tham gia (giờ Việt Nam)
            <input
              type="datetime-local"
              name="deadline"
              defaultValue={deadlineInput(data.serverTime)}
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            Chốt phương án
          </button>
        </fieldset>
      </form>
      {pending && (
        <div className="notice" role="group" aria-label="Xác nhận chốt phương án">
          {pending.reasons.includes('EARLY') && <p>Vẫn còn thời gian bình chọn.</p>}
          {pending.reasons.includes('NOT_TOP') && <p>Phương án này chưa có số phiếu cao nhất.</p>}
          <div className="actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => finalize({ ...pending.body, confirm: pending.reasons })}
            >
              Vẫn chốt phương án
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setPending(null)}>
              Quay lại chọn
            </button>
          </div>
        </div>
      )}
    </>
  );
}
