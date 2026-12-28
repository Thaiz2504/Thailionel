'use client';

import { useState } from 'react';
import Link from 'next/link';
import { busiestDays, groupAvailability } from '../../../lib/availability-ui.ts';
import { formatDay, formatWeekday, type TripOverview } from '../../../lib/trip-ui.ts';

export default function GroupAvailability({ data }: { data: TripOverview }) {
  const [weekendsOnly, setWeekendsOnly] = useState(false);
  const [order, setOrder] = useState('date');
  const [expanded, setExpanded] = useState(false);
  const days = groupAvailability(data);
  const filtered = days.filter((item) => !weekendsOnly || item.weekend);
  const sorted =
    order === 'popular'
      ? [...filtered].sort((a, b) => b.count - a.count || a.day.localeCompare(b.day))
      : filtered;
  const visible = expanded ? sorted : sorted.slice(0, 14);
  const highlights = busiestDays(filtered);
  const maximum = Math.max(1, data.members.length);

  return (
    <section
      className="panel group-availability trip-anchor"
      id="group-availability"
      aria-labelledby="group-days-title"
      tabIndex={-1}
    >
      <h2 id="group-days-title">Lịch rảnh của cả nhóm</h2>
      <p className="muted small">
        Tổng hợp ngày rảnh đã lưu. Mỗi ngày được đếm riêng, giúp nhóm cân nhắc trước khi đưa ra phương án.
      </p>
      <div className="group-days-controls">
        <label>
          Sắp xếp
          <select
            value={order}
            onChange={(event) => setOrder(event.target.value)}
            aria-controls="group-days-results"
          >
            <option value="date">Theo ngày</option>
            <option value="popular">Nhiều người rảnh trước</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={weekendsOnly}
            onChange={(event) => setWeekendsOnly(event.target.checked)}
            aria-controls="group-days-results"
          />
          Chỉ cuối tuần
        </label>
      </div>
      {highlights.length > 0 && (
        <div className="group-days-highlights">
          <p className="small">Ngày có nhiều người rảnh{weekendsOnly ? ' cuối tuần' : ''}</p>
          <ul>
            {highlights.map((item) => (
              <li key={item.day}>
                <strong>{formatDay(item.day)}</strong>
                <span>{item.count} người rảnh</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="small muted" role="status">
        Hiển thị {visible.length}/{sorted.length} ngày
        {highlights.length === 0 ? ' · Chưa có ngày rảnh đã lưu trong kết quả này.' : ''}
      </p>
      <div id="group-days-results">
        {sorted.length === 0 ? (
          <p className="notice">Khung ngày này không có cuối tuần. Bỏ lọc để xem các ngày khác.</p>
        ) : (
          <ul className="group-days-grid">
            {visible.map((item) => (
              <li key={item.day} data-popular={item.count > 0 && item.count === highlights[0]?.count}>
                <span className="small muted">{formatWeekday(item.day)}</span>
                <strong>{formatDay(item.day)}</strong>
                <span className="group-day-track" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (item.count / maximum) * 100)}%` }} />
                </span>
                <span className="small">{item.count} người rảnh</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="actions">
        {sorted.length > 14 && (
          <button
            type="button"
            className="secondary"
            aria-expanded={expanded}
            aria-controls="group-days-results"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Thu gọn lịch nhóm' : `Xem đủ ${sorted.length} ngày`}
          </button>
        )}
        {data.allowedActions.includes('OPEN_POLL') && (
          <Link href="#open-poll">Soạn phương án từ lịch nhóm ↗</Link>
        )}
      </div>
    </section>
  );
}
