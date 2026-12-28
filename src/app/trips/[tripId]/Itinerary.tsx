'use client';
import { useState } from 'react';
import { post } from '../../../lib/api';
import { enumerateDays, formatDay, type TripOverview } from '../../../lib/trip-ui';
import type { Stop } from '../../../server/application/itinerary';
import type { RunAction } from './TripActions';
import TravelIcon from '../../components/TravelIcon';
import './journey.css';

function PlaceMap({ place }: { place: string }) {
  const [open, setOpen] = useState(false);
  const query = encodeURIComponent(place);
  return (
    <div className="place-map">
      <div className="route-tools">
        <button type="button" className="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
          <TravelIcon name="compass" size={18} />
          {open ? 'Ẩn bản đồ' : 'Xem bản đồ'}
        </button>
        <a
          href={'https://www.google.com/maps/dir/?api=1&destination=' + query}
          rel="noopener noreferrer"
          target="_blank"
        >
          Chỉ đường ↗
        </a>
      </div>
      {open && (
        <>
          <iframe
            title={'Bản đồ ' + place}
            loading="lazy"
            referrerPolicy="no-referrer"
            src={'https://www.google.com/maps?q=' + query + '&output=embed'}
          />
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={'https://www.google.com/maps/search/?api=1&query=' + query}
          >
            Mở trong Google Maps ↗
          </a>
        </>
      )}
    </div>
  );
}

export default function Itinerary({
  data,
  plan,
  endpoint,
  busy,
  run,
}: {
  data: TripOverview;
  plan: TripOverview['options'][number];
  endpoint: string;
  busy: boolean;
  run: RunAction;
}) {
  const days = enumerateDays(plan.startDate, plan.endDate);
  const [day, setDay] = useState(plan.startDate);
  const [draft, setDraft] = useState<Stop | null>(null);
  const [remove, setRemove] = useState<Stop | null>(null);
  const editable = data.role === 'ORGANIZER' && data.trip.status === 'FINALIZED';
  const stops = (data.itinerary ?? []).filter((item) => item.day === day);
  function save(item: Stop, deleting = false) {
    void run(async () => {
      const { id, version, ...fields } = item;
      await post(
        endpoint + '/itinerary',
        deleting
          ? { action: 'remove', id, version }
          : id
            ? { ...item, action: 'edit' }
            : { ...fields, action: 'add' },
      );
      setDraft(null);
      setRemove(null);
      setDay(item.day);
      return deleting ? 'Đã xóa hoạt động.' : 'Đã lưu lịch trình.';
    });
  }
  return (
    <section className="panel trip-anchor schedule" id="itinerary">
      <h2>Lịch trình từng ngày</h2>
      <div className="day-strip" role="group" aria-label="Ngày trong chuyến đi">
        {days.map((date, i) => (
          <button
            key={date}
            type="button"
            disabled={!!draft || !!remove}
            className="secondary"
            aria-pressed={date === day}
            onClick={() => setDay(date)}
          >
            Ngày {i + 1}
            <small>{formatDay(date)}</small>
          </button>
        ))}
      </div>
      {editable && draft ? (
        <form
          className="route-form"
          data-unsaved="true"
          onSubmit={(event) => {
            event.preventDefault();
            save(draft);
          }}
        >
          <h3>{draft.id ? 'Sửa hoạt động' : 'Hoạt động mới'}</h3>
          <div>
            <label>
              Ngày
              <select value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })}>
                {days.map((d) => (
                  <option value={d} key={d}>
                    {formatDay(d)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Giờ bắt đầu
              <input
                type="time"
                required
                value={draft.time}
                onChange={(e) => setDraft({ ...draft, time: e.target.value })}
              />
            </label>
          </div>
          <label>
            Hoạt động
            <input
              name="stop-title"
              required
              maxLength={100}
              placeholder="Ngắm bình minh"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Địa điểm hoặc địa chỉ
            <input
              name="stop-place"
              required
              maxLength={180}
              placeholder="Bãi biển Mỹ Khê, Đà Nẵng"
              value={draft.place}
              onChange={(e) => setDraft({ ...draft, place: e.target.value })}
            />
          </label>
          <div className="route-tools">
            <button type="submit" disabled={busy || !draft.title.trim() || !draft.place.trim()}>
              Lưu hoạt động
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setDraft(null)}>
              Bỏ qua
            </button>
          </div>
        </form>
      ) : (
        <>
          {!stops.length && (
            <div className="route-empty">
              <strong>{plan.destination}</strong>
              <p className="muted">Ngày này chưa có hoạt động.</p>
              <PlaceMap place={plan.destination} />
            </div>
          )}
          <ol className="stop-list">
            {stops.map((item) => (
              <li key={item.id}>
                <time>{item.time}</time>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.place}</p>
                  <PlaceMap key={item.place} place={item.place} />
                  {editable &&
                    (remove?.id === item.id ? (
                      <div>
                        <p>Xóa hoạt động này khỏi lịch của cả nhóm?</p>
                        <div className="route-tools">
                          <button disabled={busy} onClick={() => save(remove, true)}>
                            Xác nhận xóa
                          </button>
                          <button className="secondary" disabled={busy} onClick={() => setRemove(null)}>
                            Giữ lại
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="route-tools">
                        <button
                          className="secondary edit-stop"
                          disabled={busy || !!remove}
                          onClick={() => setDraft(item)}
                        >
                          Sửa
                        </button>
                        <button
                          className="secondary remove-stop"
                          disabled={busy || !!remove}
                          onClick={() => setRemove(item)}
                        >
                          Xóa
                        </button>
                      </div>
                    ))}
                </div>
              </li>
            ))}
          </ol>
          {editable && (
            <button
              className="add-stop"
              disabled={busy || !!remove}
              onClick={() => setDraft({ id: '', version: 0, day, time: '08:00', title: '', place: '' })}
            >
              Thêm hoạt động
            </button>
          )}
        </>
      )}
    </section>
  );
}
