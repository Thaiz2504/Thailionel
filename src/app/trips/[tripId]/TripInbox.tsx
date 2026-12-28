'use client';
import { useEffect, useRef, useState } from 'react';
import { updates } from '../../../shared/notifications';
import { formatInstant, type TripOverview } from '../../../lib/trip-ui';
import TravelIcon from '../../components/TravelIcon';
import './inbox.css';

function readIds(key: string): string[] {
  const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
  return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
}

export default function TripInbox({ data }: { data: TripOverview }) {
  const key = 'ck:read:' + data.trip.id + ':' + data.me.id;
  const dialog = useRef<HTMLDialogElement>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [temporary, setTemporary] = useState(false);
  const [onlyNew, setOnlyNew] = useState(false);
  const items = data.notifications ?? [];
  const unread = items.filter((item) => !seen.includes(item.id));
  const shown = onlyNew ? unread : items;
  useEffect(() => {
    function sync(event?: StorageEvent) {
      if (event && event.key !== key && event.key !== null) return;
      try {
        setSeen(readIds(key));
      } catch {
        setTemporary(true);
      }
    }
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key]);
  function mark(ids: string[]) {
    let next = [...new Set([...seen, ...ids])];
    try {
      next = [...new Set([...readIds(key), ...next])].slice(-120);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setTemporary(true);
    }
    setSeen(next);
  }
  return (
    <>
      <button
        type="button"
        className="secondary inbox-trigger"
        aria-haspopup="dialog"
        onClick={() => {
          setOnlyNew(false);
          dialog.current?.showModal();
        }}
      >
        <TravelIcon name="bell" size={20} />
        <span>Thông báo</span>
        <span aria-live="polite">
          {unread.length > 0 && (
            <span className="inbox-count">
              {unread.length}
              <span className="sr-only"> chưa đọc</span>
            </span>
          )}
        </span>
      </button>
      <dialog className="trip-inbox" ref={dialog} aria-labelledby="inbox-title">
        <header>
          <h2 id="inbox-title">Thông báo</h2>
          <button
            type="button"
            className="secondary"
            aria-label="Đóng thông báo"
            onClick={() => dialog.current?.close()}
          >
            <TravelIcon name="close" />
          </button>
        </header>
        <p className="inbox-trip">{data.trip.name}</p>
        <div className="inbox-tools">
          <button className="secondary" aria-pressed={onlyNew} onClick={() => setOnlyNew(!onlyNew)}>
            Chưa đọc ({unread.length})
          </button>
          <button
            className="secondary"
            disabled={!unread.length}
            onClick={() => mark(unread.map((item) => item.id))}
          >
            Đánh dấu đã đọc tất cả
          </button>
        </div>
        <div className="inbox-scroll">
          {shown.length ? (
            <ol>
              {shown.map((item) => {
                const read = seen.includes(item.id);
                const icon = /^(EXPENSE|SETTLEMENT)/.test(item.action)
                  ? 'wallet'
                  : /POLL|VOTE|BALLOT|DEADLINE|AVAILABILITY/.test(item.action)
                    ? 'calendar'
                    : 'users';
                return (
                  <li key={item.id} data-new={!read}>
                    <TravelIcon name={icon} size={21} />
                    <div>
                      <strong>{updates[item.action]}</strong>
                      <time dateTime={item.createdAt}>{formatInstant(item.createdAt)}</time>
                    </div>
                    {read ? (
                      <span className="inbox-read" aria-label="Đã đọc" role="img">
                        <TravelIcon name="check" size={18} />
                      </span>
                    ) : (
                      <button
                        className="secondary inbox-mark"
                        aria-label={'Đánh dấu đã đọc: ' + updates[item.action]}
                        title="Đánh dấu đã đọc"
                        onClick={() => mark([item.id])}
                      >
                        <TravelIcon name="check" size={18} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="inbox-empty" role="status">
              <TravelIcon name="waves" size={36} />
              <p>{items.length ? 'Bạn đã đọc hết thông báo' : 'Chưa có cập nhật từ nhóm'}</p>
            </div>
          )}
        </div>
        <p className="inbox-note">
          {temporary
            ? 'Trình duyệt chặn lưu trữ. Dấu đã đọc chỉ giữ đến khi rời trang.'
            : 'Tối đa 30 thông báo gần nhất · Trạng thái đọc lưu trên trình duyệt này'}
        </p>
      </dialog>
    </>
  );
}
