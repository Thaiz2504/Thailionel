'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { ApiError, post } from '../../lib/api.ts';
import {
  filterTrips,
  sortTrips,
  formatDay,
  formatMoney,
  shiftDay,
  statusLabels,
  todayInput,
  type TripSort,
  type TripStatusFilter,
  type TripSummary,
} from '../../lib/trip-ui.ts';
import { Notice, useRequestKey, useResource } from '../components/client.tsx';
import { PrivacyAction, PrivacyDone } from '../components/PrivacyAction.tsx';
import { findTripIdea, ideaTripUrl, type TripIdea } from '../../lib/trip-ideas.ts';
import { clearFormDrafts } from '../../lib/form-draft.ts';
import TravelIcon from '../components/TravelIcon.tsx';
import { usePageScroll } from '../components/usePageScroll.ts';
import { useTripListMotion } from './useTripListMotion.ts';
import ResourceState from '../components/ResourceState.tsx';
import RefreshNotice from '../components/RefreshNotice.tsx';
import StatusCard from '../components/StatusCard.tsx';
import FilterSummary, { type ActiveFilter } from '../components/FilterSummary.tsx';

const tripSortLabels: Record<TripSort, string> = {
  DEFAULT: 'Thứ tự ban đầu',
  START_ASC: 'Ngày bắt đầu tăng dần',
  START_DESC: 'Ngày bắt đầu giảm dần',
  NAME: 'Tên kèo A–Z',
};

function IdeaPreview({ idea }: { idea: TripIdea }) {
  return (
    <aside className="selected-idea" aria-label="Ý tưởng đã chọn">
      <div className="selected-idea-photo">
        <Image src={idea.image} alt={idea.alt} fill sizes="(max-width: 768px) 90vw, 450px" />
      </div>
      <div className="selected-idea-content">
        <p className="small muted">Cảm hứng cho chuyến đi</p>
        <h3>{idea.title}</h3>
        <p className="selected-idea-meta">
          {idea.days} ngày · {formatMoney(idea.budget)}/người
        </p>
        <p className="small">{idea.subtitle}</p>
        <details>
          <summary>Gợi ý hoạt động</summary>
          <ul>
            {idea.activities.map((activity) => (
              <li key={activity}>{activity}</li>
            ))}
          </ul>
        </details>
        <p className="small muted">
          Dự trù mang tính gợi ý, không phải báo giá. Cả nhóm sẽ thống nhất kế hoạch trong kèo.
        </p>
      </div>
    </aside>
  );
}

export default function TripList({ initialIdeaId }: { initialIdeaId?: string }) {
  const initialIdea = findTripIdea(initialIdeaId);
  const router = useRouter();
  const { data, error, loading, reload } = useResource<{ trips: TripSummary[] }>('/api/trips');
  const keyFor = useRequestKey();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [errorAction, setErrorAction] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [privacyDone, setPrivacyDone] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<TripStatusFilter>('ALL');
  const [sort, setSort] = useState<TripSort>('DEFAULT');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const visibleTrips = sortTrips(filterTrips(data?.trips ?? [], query, status), sort);
  const hasFilters = query.trim() !== '' || status !== 'ALL';
  const activeOptions = Number(status !== 'ALL') + Number(sort !== 'DEFAULT');
  const scope = useRef<HTMLDivElement>(null);
  const listScope = useRef<HTMLElement>(null);
  const scrollTo = usePageScroll(scope);
  const captureList = useTripListMotion(
    listScope,
    JSON.stringify([query, status, sort, visibleTrips.map((trip) => trip.id)]),
  );
  const goToCreate = () =>
    scrollTo(document.getElementById('create-trip'), document.getElementById('create-trip-name'));

  function resetFilters() {
    captureList();
    setQuery('');
    setStatus('ALL');
    setSort('DEFAULT');
  }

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
  if (status !== 'ALL')
    activeFilters.push({
      id: 'status',
      label: 'Trạng thái: ' + statusLabels[status],
      onRemove: () => {
        captureList();
        setStatus('ALL');
      },
    });
  if (sort !== 'DEFAULT')
    activeFilters.push({
      id: 'sort',
      label: 'Sắp xếp: ' + tripSortLabels[sort],
      onRemove: () => {
        captureList();
        setSort('DEFAULT');
      },
    });

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || busy || loading || error) return;
    submitting.current = true;
    const fields = new FormData(event.currentTarget);
    const body = {
      name: String(fields.get('name') ?? '').trim(),
      displayName: String(fields.get('displayName') ?? '').trim(),
      windowStart: String(fields.get('windowStart') ?? ''),
      windowEnd: String(fields.get('windowEnd') ?? ''),
    };
    setBusy(true);
    setErrorAction(undefined);
    try {
      const { tripId } = await post<{ tripId: string }>('/api/trips', body, { idempotencyKey: keyFor(body) });
      router.replace('/trips/' + tripId);
    } catch (e) {
      setErrorAction(e);
      submitting.current = false;
      setBusy(false);
    }
  }

  async function logout() {
    if (submitting.current || busy) return;
    submitting.current = true;
    setBusy(true);
    setErrorAction(undefined);
    try {
      await post('/api/auth/logout');
      try {
        clearFormDrafts(sessionStorage);
      } catch {
        /* Lưu trữ đã bị chặn. */
      }
      router.replace('/login');
    } catch (e) {
      setErrorAction(e);
      submitting.current = false;
      setBusy(false);
    }
  }

  if (privacyDone) return <PrivacyDone kind="account" />;
  if (error instanceof ApiError && error.status === 401)
    return (
      <StatusCard eyebrow="Kèo của tôi" title="Lên kế hoạch cùng nhóm bạn">
        <p>Đăng nhập bằng email để tạo và quản lý kèo.</p>
        {initialIdea && <IdeaPreview idea={initialIdea} />}
        <Link
          className="button"
          href={'/login?next=' + encodeURIComponent(initialIdea ? ideaTripUrl(initialIdea.id) : '/trips')}
        >
          Đăng nhập
        </Link>
      </StatusCard>
    );

  return (
    <div ref={scope} className="trips-workspace">
      <div className="heading trips-heading">
        <div>
          <h1>
            Kèo của tôi<span className="title-dot">.</span>
          </h1>
        </div>
        {data && (
          <div className="trips-heading-actions">
            <button type="button" disabled={busy || loading} onClick={goToCreate}>
              Tạo kèo mới <TravelIcon name="arrow" size={18} />
            </button>
            <Link className="button secondary" href="/account">
              Hồ sơ
            </Link>
            <button type="button" className="secondary" disabled={busy} onClick={logout}>
              Đăng xuất
            </button>
          </div>
        )}
      </div>
      {data && <RefreshNotice loading={loading} error={error} onRetry={reload} />}
      {!data && (
        <ResourceState
          loading={loading}
          title={loading ? 'Danh sách kèo của bạn' : 'Chưa tải được danh sách kèo'}
          description="Kiểm tra kết nối rồi thử lại để tiếp tục xem và quản lý kèo."
          error={error}
          onRetry={reload}
        />
      )}
      {data && (
        <>
          <dl className="trips-summary" aria-label="Tổng quan kèo của bạn">
            <div>
              <dt>Tất cả kèo</dt>
              <dd>{data.trips.length}</dd>
            </div>
            <div>
              <dt>Đang lên lịch</dt>
              <dd>{data.trips.filter((t) => t.status === 'COLLECTING' || t.status === 'VOTING').length}</dd>
            </div>
            <div>
              <dt>Đã chốt</dt>
              <dd>{data.trips.filter((t) => t.status === 'FINALIZED').length}</dd>
            </div>
          </dl>
          <div className="columns trips-columns">
            <section ref={listScope} className="panel trip-list-panel" aria-labelledby="trip-list-title">
              <div className="trip-list-heading">
                <h2 id="trip-list-title">Danh sách kèo</h2>
                <button
                  className="secondary refresh-trips"
                  type="button"
                  aria-label="Làm mới danh sách"
                  title="Làm mới danh sách"
                  aria-busy={loading}
                  disabled={busy || loading}
                  onClick={reload}
                >
                  <TravelIcon name="refresh" size={19} />
                </button>
              </div>
              {data.trips.length > 0 && (
                <>
                  <div className="trip-list-filters" role="search" aria-label="Tìm kèo">
                    <label className="trip-search">
                      <span className="sr-only">Tìm theo tên</span>
                      <TravelIcon name="search" size={18} />
                      <input
                        id="trip-search"
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Tìm theo tên kèo"
                        aria-controls="trip-results"
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary trip-filter-toggle"
                      aria-expanded={filtersOpen}
                      aria-controls="trip-options"
                      onClick={() => setFiltersOpen((open) => !open)}
                    >
                      <TravelIcon name="settings" size={18} />
                      Lọc{activeOptions > 0 && <span>({activeOptions})</span>}
                      <span className="sr-only"> theo trạng thái và sắp xếp</span>
                    </button>
                    <div className="trip-options" id="trip-options" data-expanded={filtersOpen}>
                      <label>
                        Trạng thái
                        <select
                          name="tripStatus"
                          value={status}
                          onChange={(event) => {
                            captureList();
                            setStatus(event.target.value as TripStatusFilter);
                          }}
                          aria-controls="trip-results"
                        >
                          <option value="ALL">Tất cả trạng thái</option>
                          {Object.entries(statusLabels).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Sắp xếp
                        <select
                          value={sort}
                          onChange={(event) => {
                            captureList();
                            setSort(event.target.value as TripSort);
                          }}
                          aria-controls="trip-results"
                          name="tripSort"
                        >
                          {Object.entries(tripSortLabels).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                  <div className="trip-list-count">
                    <p className="muted small" role="status">
                      {loading
                        ? 'Đang làm mới…'
                        : 'Hiển thị ' + visibleTrips.length + ' / ' + data.trips.length + ' kèo'}
                    </p>
                  </div>
                  <FilterSummary
                    items={activeFilters}
                    onReset={resetFilters}
                    resetLabel="Đặt lại"
                    focusTarget="#trip-search"
                    disabled={busy || loading}
                  />
                </>
              )}
              <div id="trip-results" aria-busy={loading}>
                {data.trips.length === 0 ? (
                  <div className="trips-empty">
                    <div className="trips-empty-photo">
                      <Image
                        src="/images/escape-coast.jpg"
                        alt="Bờ biển xanh và sóng vỗ trên cát"
                        fill
                        sizes="(max-width: 768px) 90vw, 55vw"
                      />
                    </div>
                    <h3>Hẹn nhau một chuyến đi.</h3>
                    <p className="muted">
                      Bạn chưa có kèo nào. Chọn khung ngày, gửi lời mời và lên kế hoạch cùng nhóm.
                    </p>
                    <button type="button" disabled={busy || loading} onClick={goToCreate}>
                      Tạo kèo đầu tiên <TravelIcon name="arrow" size={18} />
                    </button>
                    <Link href="/#kham-pha">Tìm cảm hứng đi chơi</Link>
                  </div>
                ) : visibleTrips.length === 0 ? (
                  <div className="trips-no-results">
                    <TravelIcon name="search" size={28} />
                    <h3>Chưa tìm thấy kèo phù hợp</h3>
                    <p className="muted">Thử tên khác hoặc bỏ bộ lọc để xem lại danh sách.</p>
                    <button type="button" className="secondary" onClick={resetFilters}>
                      Bỏ bộ lọc tìm kiếm
                    </button>
                  </div>
                ) : (
                  <ul className="item-list">
                    {visibleTrips.map((trip) => (
                      <li key={trip.id} className="trip-result-row" data-flip-id={trip.id}>
                        <Link className="trip-link" href={'/trips/' + trip.id}>
                          <strong>
                            {trip.name}
                            <span className="trip-arrow" aria-hidden="true">
                              <TravelIcon name="arrow" size={16} />
                            </span>
                          </strong>
                          <span className="tag" data-status={trip.status}>
                            {statusLabels[trip.status]}
                          </span>
                          <span className="muted trip-dates">
                            <TravelIcon name="calendar" size={18} />
                            {formatDay(trip.windowStart)} – {formatDay(trip.windowEnd)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
            <div className="stack">
              <section className="panel create-trip-panel" id="create-trip">
                <h2>Tạo kèo</h2>
                {initialIdea && <IdeaPreview idea={initialIdea} />}
                <form onSubmit={create}>
                  <fieldset disabled={busy || loading || Boolean(error)} aria-label="Thông tin kèo mới">
                    <label>
                      Tên kèo
                      <input
                        id="create-trip-name"
                        name="name"
                        required
                        maxLength={80}
                        placeholder="Cuối tuần ở Hội An"
                        defaultValue={initialIdea?.title ?? ''}
                      />
                    </label>
                    <label>
                      Tên bạn trong nhóm
                      <input name="displayName" required maxLength={40} autoComplete="nickname" />
                    </label>
                    <div className="form-grid">
                      <label>
                        Từ ngày
                        <input
                          type="date"
                          name="windowStart"
                          min={todayInput()}
                          required
                          value={start}
                          onChange={(e) => setStart(e.target.value)}
                        />
                      </label>
                      <label>
                        Đến ngày
                        <input
                          type="date"
                          name="windowEnd"
                          min={start || todayInput()}
                          max={start ? shiftDay(start, 89) : undefined}
                          required
                          value={end}
                          onChange={(event) => setEnd(event.target.value)}
                        />
                      </label>
                    </div>
                    <p className="muted small">Khung ngày tối đa 90 ngày.</p>
                    {initialIdea && (
                      <div className="idea-date-helper">
                        <button
                          type="button"
                          className="secondary"
                          disabled={!start}
                          onClick={() => setEnd(shiftDay(start, initialIdea.days - 1))}
                        >
                          Chọn khung {initialIdea.days} ngày theo gợi ý
                        </button>
                        <p className="small muted">
                          Chọn ngày bắt đầu trước. Bạn vẫn có thể chỉnh khung ngày để cả nhóm khai lịch rảnh.
                        </p>
                      </div>
                    )}
                    <button type="submit" disabled={busy}>
                      {busy ? 'Đang xử lý…' : 'Tạo kèo'}
                    </button>
                  </fieldset>
                </form>
                <Notice error={errorAction} />
              </section>
              <details className="panel privacy-panel">
                <summary>Tài khoản và dữ liệu</summary>
                <PrivacyAction
                  kind="account"
                  endpoint="/api/account"
                  busy={busy || loading}
                  onBusy={setBusy}
                  onComplete={() => {
                    try {
                      clearFormDrafts(sessionStorage);
                    } catch {
                      /* Lưu trữ đã bị chặn. */
                    }
                    setPrivacyDone(true);
                  }}
                  onBlocked={reload}
                  blockingTrips={data.trips.filter(
                    (trip) => trip.status !== 'CLOSED' && trip.status !== 'CANCELLED',
                  )}
                />
              </details>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
