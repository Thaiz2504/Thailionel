'use client';

import Image from 'next/image';
import Link from 'next/link';
import bayPhoto from '../../../public/images/escape-bay.jpg';
import coastPhoto from '../../../public/images/escape-coast.jpg';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  defaultIdeaFilters,
  filterTripIdeas,
  findTripIdea,
  ideaTripUrl,
  MAX_COMPARED_IDEAS,
  parseSavedIdeas,
  toggleComparedIdea,
  vibeLabels,
  type IdeaFilters,
  type TripVibe,
} from '../../lib/trip-ideas.ts';
import { formatMoney } from '../../lib/trip-ui.ts';
import TravelIcon from './TravelIcon.tsx';
import HeroTravelVideo from './HeroTravelVideo.tsx';
import TravelFilm from './TravelFilm.tsx';
import MoodTickets from './MoodTickets.tsx';
import IdeaComparison from './IdeaComparison.tsx';
import HomeMotion from './HomeMotion.tsx';
import JourneyStoryMotion from './JourneyStoryMotion.tsx';
import FilterSummary, { type ActiveFilter } from './FilterSummary.tsx';
import { useIdeaGridMotion } from './useIdeaGridMotion.ts';
import { usePageScroll } from './usePageScroll.ts';

const savedKey = 'chot-keo:saved-ideas:v1';
const ideaSortLabels = { recommended: 'Đề xuất', budget: 'Dự trù thấp', days: 'Ít ngày trước' };
const faqs = [
  [
    'Bạn bè có cần đăng ký tài khoản không?',
    'Không cần. Người tổ chức đăng nhập bằng email để tạo kèo, sau đó gửi link mời. Bạn bè chỉ cần mở link, nhập tên và tham gia.',
  ],
  [
    'Chưa biết ngày đi thì tạo kèo được không?',
    'Bạn chọn một khoảng ngày dự kiến khi tạo kèo. Mỗi người khai ngày rảnh trong khoảng đó; người tổ chức dùng kết quả để đưa ra phương án bình chọn.',
  ],
  [
    'Các ý tưởng ở đây có phải tour đặt mua không?',
    'Không. Giá gợi ý tính cho một người. Nhóm tự chọn dịch vụ và đặt chỗ.',
  ],
  [
    'Ý tưởng đã lưu được giữ ở đâu?',
    'Ý tưởng được lưu trong trình duyệt trên thiết bị này, không gắn với tài khoản. Xóa dữ liệu trình duyệt sẽ xóa danh sách đã lưu.',
  ],
  [
    'Sau chuyến đi, chia tiền như thế nào?',
    'Trong mục Chi phí, chọn người trả và người cùng chia. Sau khi chuyển tiền qua ngân hàng, người gửi ghi nhận và người nhận xác nhận.',
  ],
];

export default function HomeDiscovery() {
  const scope = useRef<HTMLElement>(null);
  const story = useRef<HTMLElement>(null);
  const scrollTo = usePageScroll(scope);
  const [draft, setDraft] = useState<IdeaFilters>(defaultIdeaFilters);
  const [filters, setFilters] = useState<IdeaFilters>(defaultIdeaFilters);
  const [saved, setSaved] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [announcement, setAnnouncement] = useState('');
  const [finderStatus, setFinderStatus] = useState('');
  const [highlight, setHighlight] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [groupSize, setGroupSize] = useState(4);
  const [compared, setCompared] = useState<string[]>([]);
  const comparisonIdeas = compared.flatMap((id) => {
    const idea = findTripIdea(id);
    return idea ? [idea] : [];
  });
  const savedRef = useRef<string[]>([]);
  const results = filterTripIdeas(filters).filter((idea) => !savedOnly || saved.includes(idea.id));
  const filtered =
    filters.vibe !== 'all' ||
    filters.days !== 'all' ||
    filters.budget !== 'all' ||
    !!filters.query?.trim() ||
    (!!filters.sort && filters.sort !== 'recommended') ||
    savedOnly;
  const visibleResults = filtered || expanded ? results : results.slice(0, 3);
  const captureGrid = useIdeaGridMotion(
    scope,
    visibleResults.map((idea) => idea.id).join('|') + ':' + groupSize,
  );

  useEffect(() => {
    try {
      const ids = parseSavedIdeas(localStorage.getItem(savedKey));
      savedRef.current = ids;
      setSaved(ids);
    } catch {
      setStorageAvailable(false);
    }
    setStorageReady(true);
    const sync = (event: StorageEvent) => {
      if (event.key === savedKey || event.key === null) {
        const ids = parseSavedIdeas(event.newValue);
        savedRef.current = ids;
        setSaved(ids);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function toggleSaved(id: string) {
    captureGrid();
    const had = savedRef.current.includes(id);
    const next = had ? savedRef.current.filter((item) => item !== id) : [...savedRef.current, id];
    savedRef.current = next;
    setSaved(next);
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
      setStorageAvailable(true);
    } catch {
      setStorageAvailable(false);
    }
    setAnnouncement(had ? 'Đã bỏ lưu ý tưởng.' : 'Đã lưu ý tưởng vào danh sách của bạn.');
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    captureGrid();
    setFilters(draft);
    setSavedOnly(false);
    setHighlight(null);
    setFinderStatus(
      `Tìm thấy ${filterTripIdeas(draft).length} ý tưởng phù hợp. Kết quả ở phần khám phá bên dưới.`,
    );
    requestAnimationFrame(() =>
      scrollTo(document.getElementById('kham-pha'), document.getElementById('kham-pha')),
    );
  }
  function reset() {
    captureGrid();
    setDraft(defaultIdeaFilters);
    setFilters(defaultIdeaFilters);
    setSavedOnly(false);
    setHighlight(null);
  }
  function showAllSaved() {
    captureGrid();
    setDraft(defaultIdeaFilters);
    setFilters(defaultIdeaFilters);
    setHighlight(null);
  }
  function compare(id: string) {
    setCompared((current) => toggleComparedIdea(current, id));
    setAnnouncement(
      compared.includes(id) ? 'Đã bỏ ý tưởng khỏi bảng so sánh.' : 'Đã thêm ý tưởng vào bảng so sánh.',
    );
    if (compared.includes(id))
      requestAnimationFrame(() => {
        (document.getElementById('idea-comparison') ?? document.getElementById('idea-search'))?.focus({
          preventScroll: true,
        });
      });
  }
  function showComparison() {
    const panel = document.getElementById('idea-comparison');
    scrollTo(panel, panel);
  }
  function updateDiscovery(next: Partial<IdeaFilters>) {
    captureGrid();
    setFilters((current) => ({ ...current, ...next }));
    setDraft((current) => ({ ...current, ...next }));
    setHighlight(null);
  }
  function coastPreset() {
    captureGrid();
    const next: IdeaFilters = { ...defaultIdeaFilters, vibe: 'coast' };
    setDraft(next);
    setFilters(next);
    setSavedOnly(false);
    setHighlight(null);
  }
  function surprise() {
    const pool = results.filter((idea) => idea.id !== highlight);
    const candidates = pool.length ? pool : results;
    if (!candidates.length) {
      setAnnouncement('Chưa có ý tưởng phù hợp. Hãy thử xóa bộ lọc.');
      return;
    }
    const idea = candidates[Math.floor(Math.random() * candidates.length)]!;
    captureGrid();
    setExpanded(true);
    setHighlight(idea.id);
    setAnnouncement('Chiếc kèo ngẫu hứng của bạn: ' + idea.title);
    requestAnimationFrame(() => {
      const card = document.getElementById('idea-' + idea.id);
      scrollTo(card, card, true);
    });
  }

  const activeFilters: ActiveFilter[] = [];
  if (filters.query?.trim())
    activeFilters.push({
      id: 'query',
      label: 'Tìm: “' + filters.query.trim() + '”',
      onRemove: () => updateDiscovery({ query: '' }),
    });
  if (filters.vibe !== 'all')
    activeFilters.push({
      id: 'vibe',
      label: 'Gu: ' + vibeLabels[filters.vibe],
      onRemove: () => updateDiscovery({ vibe: 'all' }),
    });
  if (filters.days !== 'all')
    activeFilters.push({
      id: 'days',
      label: 'Thời gian: ' + filters.days + ' ngày',
      onRemove: () => updateDiscovery({ days: 'all' }),
    });
  if (filters.budget !== 'all')
    activeFilters.push({
      id: 'budget',
      label: 'Dự trù đến ' + formatMoney(Number(filters.budget)),
      onRemove: () => updateDiscovery({ budget: 'all' }),
    });
  if (filters.sort && filters.sort !== 'recommended')
    activeFilters.push({
      id: 'sort',
      label: 'Sắp xếp: ' + ideaSortLabels[filters.sort],
      onRemove: () => updateDiscovery({ sort: 'recommended' }),
    });
  if (savedOnly)
    activeFilters.push({
      id: 'saved',
      label: 'Chỉ ý tưởng đã lưu',
      onRemove: () => {
        captureGrid();
        setSavedOnly(false);
        setHighlight(null);
      },
    });

  return (
    <main className="journey-home" id="main-content" tabIndex={-1} ref={scope}>
      <HomeMotion scope={scope} />
      <section className="escape-hero" aria-labelledby="escape-title">
        <div className="hero-media-layer" aria-hidden="true">
          <Image
            className="escape-hero-image"
            src="/images/travel-film.jpg"
            alt=""
            fill
            sizes="100vw"
            unoptimized
            preload
          />
        </div>
        <HeroTravelVideo suspended={cinemaOpen} />
        <div className="escape-hero-shade" />
        <div className="escape-hero-inner wrap">
          <div className="escape-copy">
            <h1 id="escape-title">
              Lên lịch du lịch
              <br />
              <span>cùng hội bạn</span>
            </h1>
            <p>Từ chọn ngày rảnh đến chia chi phí, cả nhóm lên kế hoạch trong 4 bước.</p>
            <div className="escape-action-row">
              <Link className="button escape-primary" href="/trips">
                Tạo kèo <TravelIcon name="arrow" size={20} />
              </Link>
              <button type="button" className="hero-watch-film" onClick={() => setCinemaOpen(true)}>
                <TravelIcon name="play" size={18} /> Xem phim
              </button>
            </div>
            <div className="escape-social">
              <TravelIcon name="users" size={22} />
              <span>Bạn bè tham gia bằng liên kết mời, không cần tài khoản.</span>
            </div>
          </div>
        </div>
        <div className="hero-bottom">
          <button
            className="hero-scroll-hint"
            type="button"
            onClick={() => {
              const finder = document.getElementById('trip-finder');
              scrollTo(finder, document.getElementById('finder-title'));
            }}
          >
            <TravelIcon name="compass" size={20} /> Tìm ý tưởng chuyến đi <TravelIcon name="down" size={18} />
          </button>
        </div>
        <svg className="hero-flight" viewBox="0 0 400 110" fill="none" aria-hidden="true">
          <path d="M5 80c60-95 140 50 210-3S330 5 385 28" stroke="currentColor" strokeDasharray="5 7" />
          <path d="m370 15 24 10-23 11 5-10-6-11Z" fill="currentColor" />
        </svg>
      </section>
      <search id="trip-finder" className="finder-section section-shell wrap" aria-labelledby="finder-title">
        <form className="idea-finder" aria-labelledby="finder-title" onSubmit={search}>
          <div className="finder-heading">
            <h2 id="finder-title" tabIndex={-1}>
              Tìm chuyến đi
            </h2>
          </div>
          <label>
            <span>
              <TravelIcon name="pin" size={18} /> Bạn muốn đi đâu?
            </span>
            <select
              value={draft.vibe}
              onChange={(event) => setDraft({ ...draft, vibe: event.target.value as TripVibe })}
            >
              {Object.entries(vibeLabels).map(([id, text]) => (
                <option value={id} key={id}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <div className="finder-row">
            <label>
              <span>
                <TravelIcon name="calendar" size={18} /> Thời gian
              </span>
              <select
                value={draft.days}
                onChange={(event) => setDraft({ ...draft, days: event.target.value as IdeaFilters['days'] })}
              >
                <option value="all">Linh hoạt</option>
                <option value="1">1 ngày</option>
                <option value="2">2 ngày</option>
                <option value="3">3 ngày</option>
              </select>
            </label>
            <label>
              <span>
                <TravelIcon name="wallet" size={18} /> Dự trù / người
              </span>
              <select
                value={draft.budget}
                onChange={(event) =>
                  setDraft({ ...draft, budget: event.target.value as IdeaFilters['budget'] })
                }
              >
                <option value="all">Chưa đặt mức</option>
                <option value="1000000">Đến 1 triệu</option>
                <option value="2000000">Đến 2 triệu</option>
              </select>
            </label>
          </div>
          <button type="submit">
            Tìm ý tưởng <TravelIcon name="arrow" size={18} />
          </button>
          <p className="finder-note">Nhóm tự đặt dịch vụ theo gợi ý phù hợp.</p>
          <p className="finder-status" role="status">
            {finderStatus}
          </p>
        </form>
      </search>{' '}
      <section
        id="kham-pha"
        className="discovery-section section-shell wrap"
        aria-labelledby="discovery-title"
        tabIndex={-1}
      >
        <div className="section-heading">
          <div>
            <h2 id="discovery-title">
              Khám phá <em>điểm đến</em>
            </h2>
          </div>
        </div>
        <nav className="journey-ribbon" aria-label="Bắt đầu khám phá">
          <button
            type="button"
            aria-controls="idea-results"
            aria-pressed={filters.vibe === 'coast'}
            onClick={() => {
              coastPreset();
              requestAnimationFrame(() => scrollTo(document.getElementById('idea-results')));
            }}
          >
            <TravelIcon name="waves" size={20} />
            <span>
              Theo tiếng sóng<small>Những ý tưởng gần biển</small>
            </span>
            <TravelIcon name="arrow" size={16} />
          </button>
          <button
            type="button"
            aria-controls="idea-results"
            aria-pressed={filters.days === '1'}
            onClick={() => {
              captureGrid();
              const next: IdeaFilters = { ...defaultIdeaFilters, days: '1' };
              setDraft(next);
              setFilters(next);
              setSavedOnly(false);
              setHighlight(null);
              requestAnimationFrame(() => scrollTo(document.getElementById('idea-results')));
            }}
          >
            <TravelIcon name="compass" size={20} />
            <span>
              Đổi gió một ngày<small>Đi gần, vui cùng nhau</small>
            </span>
            <TravelIcon name="arrow" size={16} />
          </button>
          <Link href="/trips">
            <TravelIcon name="users" size={20} />
            <span>
              Rủ hội lên đường<small>Cùng chọn lịch, cùng chia tiền</small>
            </span>
            <TravelIcon name="arrow" size={16} />
          </Link>
        </nav>
        <div className="discovery-toolbar">
          <div className="vibe-tabs" role="group" aria-label="Gu chuyến đi">
            {Object.entries(vibeLabels).map(([id, label]) => (
              <button
                type="button"
                key={id}
                aria-pressed={filters.vibe === id}
                onClick={() => {
                  captureGrid();
                  setFilters({ ...filters, vibe: id as TripVibe });
                  setDraft({ ...draft, vibe: id as TripVibe });
                  setHighlight(null);
                }}
              >
                {id === 'all' ? 'Tất cả' : label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="saved-filter secondary"
            disabled={!storageReady}
            aria-pressed={savedOnly}
            onClick={() => {
              captureGrid();
              setSavedOnly(!savedOnly);
              setHighlight(null);
            }}
          >
            <TravelIcon name="heart" size={17} /> Đã lưu <span>{saved.length}</span>
          </button>
        </div>
        <div className="discovery-controls">
          <label className="discovery-search" htmlFor="idea-search">
            <span>Tìm cảm hứng</span>
            <span className="search-field">
              <TravelIcon name="search" size={18} />
              <input
                id="idea-search"
                type="search"
                maxLength={80}
                placeholder="Biển, bình minh, picnic…"
                value={filters.query ?? ''}
                onChange={(event) => updateDiscovery({ query: event.target.value })}
              />
            </span>
          </label>
          <label htmlFor="idea-sort">
            Sắp xếp
            <select
              id="idea-sort"
              value={filters.sort ?? 'recommended'}
              onChange={(event) => updateDiscovery({ sort: event.target.value as IdeaFilters['sort'] })}
            >
              {Object.entries(ideaSortLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="idea-group-size">
            Hội mình có
            <select
              id="idea-group-size"
              aria-describedby="group-budget-note"
              value={groupSize}
              onChange={(event) => {
                captureGrid();
                setGroupSize(Number(event.target.value));
              }}
            >
              {[2, 4, 6, 8, 10, 12].map((count) => (
                <option key={count} value={count}>
                  {count} người
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="group-budget-note" id="group-budget-note">
          Dự trù nhóm = số người × chi phí ước tính mỗi người.
        </p>
        <FilterSummary items={activeFilters} onReset={reset} focusTarget="#idea-search" />
        <div className="comparison-toolbar">
          <p className="small muted" id="comparison-help">
            So sánh tối đa {MAX_COMPARED_IDEAS} điểm đến.
          </p>
          <button
            type="button"
            className="secondary"
            disabled={compared.length === 0}
            onClick={showComparison}
            aria-controls={compared.length > 0 ? 'idea-comparison' : undefined}
          >
            Xem so sánh ({compared.length}/{MAX_COMPARED_IDEAS})
          </button>
        </div>
        <div className="discovery-status" id="idea-results" tabIndex={-1}>
          <p role="status">
            {visibleResults.length < results.length ? visibleResults.length + ' / ' : ''}
            {results.length} ý tưởng cho chuyến đi của bạn
          </p>
          <div>
            <button type="button" className="text-button" onClick={surprise} disabled={results.length === 0}>
              <TravelIcon name="shuffle" size={16} /> Chọn ngẫu hứng
            </button>
          </div>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
        {!storageAvailable && (
          <p className="notice warning" role="status">
            Trình duyệt chưa cho phép lưu. Danh sách vẫn dùng được trong lần mở trang này.
          </p>
        )}
        {results.length === 0 ? (
          <div className="discovery-empty">
            <TravelIcon name={savedOnly ? 'heart' : 'compass'} size={42} />
            <h3>
              {savedOnly
                ? saved.length
                  ? 'Chưa có ý tưởng đã lưu khớp bộ lọc'
                  : 'Chưa lưu ý tưởng nào'
                : 'Chưa tìm thấy ý tưởng phù hợp'}
            </h3>
            <p>
              {savedOnly
                ? saved.length
                  ? 'Các ý tưởng đã lưu vẫn được giữ. Bỏ một bộ lọc hoặc xem lại toàn bộ danh sách đã lưu.'
                  : 'Bấm trái tim trên thẻ ý tưởng để lưu, rồi quay lại xem khi cần.'
                : 'Chưa có ý tưởng khớp tất cả lựa chọn. Thử một gu khác hoặc nới thời gian, mức dự trù.'}
            </p>
            <button
              type="button"
              onClick={(event) => {
                const restoreFocus = event.currentTarget === document.activeElement;
                if (savedOnly && saved.length) showAllSaved();
                else reset();
                if (restoreFocus)
                  requestAnimationFrame(() =>
                    document.getElementById('idea-results')?.focus({ preventScroll: true }),
                  );
              }}
            >
              {savedOnly && saved.length ? 'Xem tất cả ý tưởng đã lưu' : 'Khám phá tất cả ý tưởng'}{' '}
              <TravelIcon name="arrow" size={17} />
            </button>
          </div>
        ) : (
          <div className="idea-grid">
            {visibleResults.map((idea) => (
              <article
                className={'idea-card' + (highlight === idea.id ? ' idea-highlight' : '')}
                key={idea.id}
                id={'idea-' + idea.id}
                tabIndex={-1}
              >
                <div className="idea-photo">
                  <Image
                    src={idea.image}
                    alt={idea.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 33vw"
                  />
                  <span className="idea-tag">{idea.tag}</span>
                  <button
                    type="button"
                    className="save-idea"
                    disabled={!storageReady}
                    aria-label={(saved.includes(idea.id) ? 'Bỏ lưu: ' : 'Lưu ý tưởng: ') + idea.title}
                    aria-pressed={saved.includes(idea.id)}
                    onClick={() => toggleSaved(idea.id)}
                  >
                    <TravelIcon name="heart" size={20} />
                  </button>
                </div>
                <div className="idea-body">
                  <div className="idea-meta">
                    <span>
                      <TravelIcon name="calendar" size={15} /> {idea.days} ngày
                      {idea.days > 1 ? ' ' + (idea.days - 1) + ' đêm' : ''}
                    </span>
                    <span>{vibeLabels[idea.vibe]}</span>
                  </div>
                  <h3>{idea.title}</h3>
                  <p>{idea.subtitle}</p>
                  <details className="idea-details">
                    <summary>
                      Gợi ý cho chuyến đi{' '}
                      <span aria-hidden="true">
                        <TravelIcon name="plus" size={18} />
                      </span>
                    </summary>
                    <ul>
                      {idea.activities.map((activity) => (
                        <li key={activity}>{activity}</li>
                      ))}
                    </ul>
                  </details>
                  <div className="idea-card-bottom">
                    <div>
                      <span>Dự trù gợi ý / người</span>
                      <strong>{formatMoney(idea.budget)}</strong>
                      <span className="idea-group-budget">
                        Hội {groupSize} người: <b>{formatMoney(idea.budget * groupSize)}</b>
                      </span>
                    </div>
                    <Link href={ideaTripUrl(idea.id)} aria-label={'Lên kèo: ' + idea.title}>
                      Lên kèo <TravelIcon name="arrow" size={18} />
                    </Link>
                  </div>
                </div>
                <button
                  type="button"
                  className="compare-idea secondary"
                  aria-pressed={compared.includes(idea.id)}
                  aria-label={
                    (compared.includes(idea.id) ? 'Đã chọn so sánh: ' : 'Thêm vào so sánh: ') + idea.title
                  }
                  aria-describedby="comparison-help"
                  disabled={!compared.includes(idea.id) && compared.length >= MAX_COMPARED_IDEAS}
                  onClick={() => compare(idea.id)}
                >
                  <TravelIcon name={compared.includes(idea.id) ? 'check' : 'compass'} size={16} />
                  {compared.includes(idea.id) ? 'Đã chọn so sánh' : 'Thêm vào so sánh'}
                </button>
              </article>
            ))}
          </div>
        )}
        {visibleResults.length < results.length && (
          <div className="more-ideas">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                captureGrid();
                setExpanded(true);
              }}
            >
              Khám phá thêm {results.length - visibleResults.length} ý tưởng{' '}
              <TravelIcon name="arrow" size={17} />
            </button>
          </div>
        )}
        <IdeaComparison
          ideas={comparisonIdeas}
          groupSize={groupSize}
          onRemove={compare}
          onClear={() => {
            setCompared([]);
            setAnnouncement('Đã bỏ tất cả ý tưởng khỏi bảng so sánh.');
            document.getElementById('idea-search')?.focus();
          }}
        />
        <p className="discovery-footnote">
          Một vài gợi ý để bắt đầu. Ảnh mang tính cảm hứng; mức dự trù không phải báo giá và chưa tính theo
          điểm khởi hành của nhóm.
        </p>
      </section>
      <TravelFilm open={cinemaOpen} onOpenChange={setCinemaOpen} />
      <MoodTickets />
      <section
        id="cach-hoat-dong"
        ref={story}
        className="story-section steps-section section-shell wrap"
        aria-labelledby="steps-title"
      >
        <JourneyStoryMotion scope={story} />
        <div className="story-collage">
          <div className="story-photo-main">
            <Image
              src={bayPhoto}
              placeholder="blur"
              alt="Thuyền nhỏ len giữa những hòn đảo xanh"
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
            />
          </div>
          <div className="story-photo-small">
            <Image
              src={coastPhoto}
              placeholder="blur"
              alt="Nắng trên bãi biển và bóng dừa nghiêng"
              fill
              sizes="(max-width: 768px) 50vw, 48vw"
            />
          </div>
        </div>
        <div className="story-copy">
          <h2 id="steps-title">Lên kèo trong 4 bước</h2>
          <div className="journey-steps">
            <article>
              <span className="step-top">
                <TravelIcon name="users" size={28} />
                <b>01</b>
                <span className="step-route" aria-hidden="true">
                  <span className="step-route-fill" />
                </span>
              </span>
              <h3>Mời bạn bè</h3>
              <p>Đặt tên chuyến đi rồi gửi liên kết hoặc mã QR cho nhóm.</p>
            </article>
            <article>
              <span className="step-top">
                <TravelIcon name="calendar" size={28} />
                <b>02</b>
                <span className="step-route" aria-hidden="true">
                  <span className="step-route-fill" />
                </span>
              </span>
              <h3>Chọn ngày rảnh</h3>
              <p>Mỗi người chọn ngày rảnh. Cả hội bình chọn phương án muốn đi nhất.</p>
            </article>
            <article>
              <span className="step-top">
                <TravelIcon name="compass" size={28} />
                <b>03</b>
                <span className="step-route" aria-hidden="true">
                  <span className="step-route-fill" />
                </span>
              </span>
              <h3>Chốt lịch trình</h3>
              <p>Xác nhận ai sẽ đi, thêm giờ hẹn và địa điểm cho từng ngày.</p>
            </article>
            <article>
              <span className="step-top">
                <TravelIcon name="wallet" size={28} />
                <b>04</b>
              </span>
              <h3>Chia chi phí</h3>
              <p>Đặt hạn mức, lưu hóa đơn và đối chiếu tiền từng người đã trả.</p>
            </article>
          </div>
          <Link className="button" href="/trips">
            Tạo kèo <TravelIcon name="arrow" size={18} />
          </Link>
        </div>
      </section>
      <section id="hoi-dap" className="faq-section section-shell wrap" aria-labelledby="faq-title">
        <div>
          <h2 id="faq-title">Hỏi đáp về Chốt Kèo</h2>

          <div className="faq-photo">
            <Image
              src="/images/escape-coast.jpg"
              alt="Bãi cát sáng bên làn nước biển xanh"
              fill
              sizes="(max-width: 768px) 100vw, 54vw"
            />
          </div>
        </div>
        <div className="faq-list">
          {faqs.map(([question, answer]) => (
            <details name="travel-faq" key={question}>
              <summary>
                {question}
                <span className="faq-plus" aria-hidden="true">
                  <TravelIcon name="plus" size={20} />
                </span>
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="departure-banner" aria-labelledby="departure-title">
        <div className="departure-content section-shell wrap">
          <div>
            <h2 id="departure-title">Rủ bạn bè chọn ngày đi</h2>
            <Link className="button" href="/trips">
              Tạo kèo <TravelIcon name="arrow" size={20} />
            </Link>
            <p className="departure-note">Chỉ người tạo kèo cần tài khoản.</p>
          </div>
          <div className="departure-photo">
            <Image
              src="/images/escape-bay.jpg"
              alt="Những hòn đảo xanh giữa vịnh biển"
              fill
              sizes="(max-width: 768px) 100vw, 54vw"
            />
          </div>
        </div>
      </section>
    </main>
  );
}
