'use client';

import { useState } from 'react';
import { downloadText } from '../../../lib/download.ts';
import { finalPlan, tripCalendar, tripPlanText } from '../../../lib/trip-export.ts';
import type { TripOverview } from '../../../lib/trip-ui.ts';
import TravelIcon from '../../components/TravelIcon.tsx';
import { Notice } from '../../components/client.tsx';
import { useClipboard } from '../../components/useClipboard.ts';

export default function TripPlanTools({ data }: { data: TripOverview }) {
  const [notice, setNotice] = useState<{ message?: string; error?: unknown }>({});
  const copyText = tripPlanText(data) ?? '';
  const clipboard = useClipboard<HTMLTextAreaElement>(copyText, 'Đã sao chép tóm tắt chuyến đi.');
  const plan = finalPlan(data);
  if (!plan) return null;

  function saveCalendar() {
    try {
      downloadText(tripCalendar(data)!, 'chot-keo-chuyen-di.ics', 'text/calendar;charset=utf-8');
      setNotice({ message: 'Đã chuẩn bị tệp lịch. Mở tệp trong ứng dụng lịch để thêm chuyến đi.' });
    } catch (error) {
      setNotice({ error });
    }
  }

  return (
    <div className="plan-tools" role="group" aria-label="Lưu và chia sẻ kế hoạch">
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={clipboard.pending}
          aria-busy={clipboard.pending}
          onClick={() => {
            setNotice({});
            void clipboard.copy();
          }}
        >
          <TravelIcon name="arrow" size={18} />
          {clipboard.pending ? 'Đang sao chép…' : 'Sao chép tóm tắt'}
        </button>
        <button type="button" className="secondary" onClick={saveCalendar}>
          <TravelIcon name="calendar" size={18} />
          Tải lịch chuyến đi
        </button>
      </div>
      <p className="small muted">
        Tệp lịch là sự kiện cả ngày theo phương án đã chốt. Khi kế hoạch đổi, hãy kiểm tra và cập nhật lịch
        của bạn.
      </p>
      {clipboard.manual && (
        <label>
          Tóm tắt để sao chép
          <textarea
            ref={clipboard.field}
            readOnly
            rows={9}
            value={copyText}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
      <Notice message={clipboard.message} tone={clipboard.manual ? 'info' : 'success'} />
      <Notice message={notice.message} error={notice.error} />
    </div>
  );
}
