'use client';

import { useState } from 'react';
import { enumerateDays, formatDay, formatWeekday, type TripOverview } from '../../../lib/trip-ui.ts';
import TravelIcon from '../../components/TravelIcon.tsx';

type Props = {
  data: TripOverview;
  optionCount: number;
  busy: boolean;
  applyDates: (index: number, start: string, end: string) => void;
};

export default function DateSuggestions({ data, optionCount, busy, applyDates }: Props) {
  const [duration, setDuration] = useState(1);
  const [target, setTarget] = useState(0);
  const [notice, setNotice] = useState('');
  const index = Math.min(target, optionCount - 1);
  const range = enumerateDays(data.trip.windowStart, data.trip.windowEnd);
  const choices = data.suggestedDates?.filter((item) => item.duration === duration) ?? [];
  const declared = data.members.filter((member) => member.daysDeclared > 0).length;

  return (
    <details className="date-suggestions" onToggle={() => setNotice('')}>
      <summary>
        <TravelIcon name="calendar" size={19} /> Tìm ngày đi chung
      </summary>
      <p className="small">
        {declared}/{data.members.length} người đã chọn ngày rảnh. Chỉ tính người rảnh đủ mọi ngày trong chuyến
        đi.
      </p>
      <div className="form-grid">
        <label>
          Thời lượng
          <select
            value={duration}
            onChange={(event) => {
              setDuration(Number(event.target.value));
              setNotice('');
            }}
          >
            {range.slice(0, 7).map((day, i) => (
              <option key={day} value={i + 1}>
                {i + 1} ngày
              </option>
            ))}
          </select>
        </label>
        <label>
          Điền ngày vào
          <select
            value={index}
            onChange={(event) => {
              setTarget(Number(event.target.value));
              setNotice('');
            }}
          >
            {Array.from({ length: optionCount }, (_, i) => (
              <option key={i} value={i}>
                Phương án {i + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      {choices.length > 0 ? (
        <>
          <p className="small muted">
            Ưu tiên lịch có nhiều người nhất, rồi đến ngày sớm nhất. Chọn lịch sẽ thay hai ngày của phương án{' '}
            {index + 1}.
          </p>
          <ul>
            {choices.map((item) => {
              const label =
                formatWeekday(item.start) +
                ' ' +
                formatDay(item.start) +
                (duration === 1 ? '' : ' – ' + formatWeekday(item.end) + ' ' + formatDay(item.end));
              return (
                <li key={item.start}>
                  <div>
                    <strong>{label}</strong>
                    <span>
                      {item.count}/{data.members.length} người rảnh trọn chuyến
                    </span>
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    aria-label={'Dùng lịch ' + label + ' cho phương án ' + (index + 1)}
                    onClick={() => {
                      applyDates(index, item.start, item.end);
                      setNotice(
                        'Đã điền ' +
                          label +
                          ' vào phương án ' +
                          (index + 1) +
                          '. Bạn vẫn có thể sửa ngày trước khi mở bình chọn.',
                      );
                    }}
                  >
                    Dùng lịch
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="small" role="status">
          {declared === 0
            ? 'Hãy lưu lịch rảnh của bạn hoặc mời nhóm chọn ngày trước.'
            : 'Chưa có ai rảnh đủ ' +
              duration +
              ' ngày liên tiếp từ hôm nay. Bạn có thể chọn thời lượng khác hoặc điền ngày thủ công.'}
        </p>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
    </details>
  );
}
