'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  defaultPreparation,
  MAX_PREPARATION_ITEMS,
  MAX_PREPARATION_LABEL,
  parsePreparation,
  preparationText,
  withBeachPreparation,
  type PreparationItem,
} from '../../../lib/trip-preparation.ts';
import { downloadText } from '../../../lib/download.ts';
import TravelIcon from '../../components/TravelIcon.tsx';

export default function TripPreparation({ tripName, storageKey }: { tripName: string; storageKey: string }) {
  const [items, setItems] = useState<PreparationItem[]>(defaultPreparation);
  const latest = useRef(items);
  const [ready, setReady] = useState(false);
  const [label, setLabel] = useState('');
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [message, setMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const completed = items.filter((item) => item.done).length;

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      const saved = parsePreparation(raw);
      if (saved) {
        latest.current = saved;
        setItems(saved);
      } else if (raw) {
        sessionStorage.removeItem(storageKey);
        setMessage('Bản lưu không đọc được. Đã mở danh sách gợi ý để bạn kiểm tra lại.');
      }
    } catch {
      setStorageAvailable(false);
    }
    setReady(true);
  }, [storageKey]);

  function save(next: PreparationItem[], notice: string) {
    latest.current = next;
    setItems(next);
    setMessage(notice);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ version: 1, items: next }));
      setStorageAvailable(true);
    } catch {
      setStorageAvailable(false);
    }
  }
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = label.trim().replace(/\s+/g, ' ');
    if (!text || latest.current.length >= MAX_PREPARATION_ITEMS) {
      setMessage('Nhập tên việc, tối đa 30 việc trong danh sách.');
      return;
    }
    if (text.length > MAX_PREPARATION_LABEL || /[\u0000-\u001f\u007f]/.test(text)) {
      setMessage('Tên việc tối đa 120 ký tự và không chứa ký tự điều khiển.');
      return;
    }
    if (latest.current.some((item) => item.label.toLocaleLowerCase('vi') === text.toLocaleLowerCase('vi'))) {
      setMessage('Việc này đã có trong danh sách.');
      return;
    }
    save(
      [...latest.current, { id: crypto.randomUUID(), label: text, done: false }],
      'Đã thêm việc chuẩn bị.',
    );
    setLabel('');
    delete event.currentTarget.dataset.unsaved;
  }
  function exportList() {
    try {
      downloadText(
        preparationText(tripName, latest.current),
        'chot-keo-chuan-bi.txt',
        'text/plain;charset=utf-8',
      );
      setMessage('Đã tải danh sách chuẩn bị.');
    } catch {
      setMessage('Chưa tải được danh sách. Hãy thử lại.');
    }
  }

  return (
    <section
      className="panel trip-preparation trip-anchor"
      id="trip-preparation"
      aria-labelledby="preparation-title"
    >
      <div className="preparation-heading">
        <div>
          <p className="small muted">Riêng bạn · Trước giờ lên đường</p>
          <h2 id="preparation-title">Hành trang của bạn</h2>
        </div>
        <TravelIcon name="compass" size={24} />
      </div>
      <p className="small muted">
        Lưu theo kèo trong phiên trình duyệt này, không đồng bộ với thành viên khác. Tải tệp để giữ danh sách
        khi đóng phiên.
      </p>
      {!storageAvailable && (
        <p className="notice warning" role="status">
          Trình duyệt chưa cho lưu. Danh sách vẫn dùng được trên trang hiện tại; hãy tải tệp trước khi rời
          trang.
        </p>
      )}
      <div className="preparation-progress">
        <label htmlFor="preparation-progress">
          Đã chuẩn bị {completed}/{items.length} việc
        </label>
        <progress id="preparation-progress" value={completed} max={items.length || 1} />
      </div>
      <fieldset disabled={!ready} aria-label="Danh sách chuẩn bị cá nhân">
        {items.length ? (
          <ul className="preparation-list">
            {items.map((item) => (
              <li key={item.id} data-done={item.done}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() =>
                      save(
                        latest.current.map((entry) =>
                          entry.id === item.id ? { ...entry, done: !entry.done } : entry,
                        ),
                        'Đã cập nhật việc chuẩn bị.',
                      )
                    }
                  />
                  <span>{item.label}</span>
                </label>
                <button
                  type="button"
                  className="secondary preparation-remove"
                  aria-label={'Xóa việc: ' + item.label}
                  onClick={() =>
                    save(
                      latest.current.filter((entry) => entry.id !== item.id),
                      'Đã xóa việc khỏi danh sách.',
                    )
                  }
                >
                  <TravelIcon name="close" size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Danh sách đang trống. Thêm một việc bạn muốn chuẩn bị nhé.</p>
        )}
        <form className="preparation-add" onSubmit={add}>
          <label htmlFor="preparation-new">
            Thêm việc riêng
            <input
              id="preparation-new"
              name="preparationLabel"
              value={label}
              maxLength={MAX_PREPARATION_LABEL}
              required
              placeholder="Ví dụ: Mang máy ảnh"
              onChange={(event) => setLabel(event.target.value)}
            />
          </label>
          <button type="submit" disabled={!label.trim() || items.length >= MAX_PREPARATION_ITEMS}>
            Thêm việc
          </button>
        </form>
        <div className="actions preparation-tools">
          <button
            type="button"
            className="secondary"
            disabled={items.length >= MAX_PREPARATION_ITEMS}
            onClick={() =>
              save(
                withBeachPreparation(latest.current),
                'Đã bổ sung đồ đi biển còn thiếu trong giới hạn 30 việc.',
              )
            }
          >
            <TravelIcon name="waves" size={18} />
            Thêm đồ đi biển
          </button>
          <button type="button" className="secondary" onClick={exportList}>
            Tải danh sách
          </button>
          <button type="button" className="secondary" onClick={() => setConfirmReset(true)}>
            Đặt lại
          </button>
        </div>
        {confirmReset && (
          <div className="notice warning">
            <p>Đặt lại sẽ xóa việc tự thêm và bỏ toàn bộ đánh dấu đã chuẩn bị.</p>
            <div className="actions">
              <button type="button" className="secondary" onClick={() => setConfirmReset(false)}>
                Giữ danh sách
              </button>
              <button
                type="button"
                onClick={() => {
                  save(defaultPreparation(), 'Đã đặt lại danh sách gợi ý.');
                  setConfirmReset(false);
                }}
              >
                Xác nhận đặt lại
              </button>
            </div>
          </div>
        )}
      </fieldset>
      <p className="small muted" role="status" aria-live="polite">
        {ready ? message : 'Đang mở danh sách chuẩn bị…'}
      </p>
    </section>
  );
}
