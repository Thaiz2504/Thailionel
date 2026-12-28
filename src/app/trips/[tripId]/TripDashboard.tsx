import Link from 'next/link';
import TripInbox from './TripInbox';
import Image from 'next/image';
import TravelIcon from '../../components/TravelIcon.tsx';
import TripTasks from './TripTasks.tsx';
import JourneyProgress from './JourneyProgress.tsx';
import { formatDay, statusLabels, type TripOverview } from '../../../lib/trip-ui.ts';

const stages = ['Lấy lịch rảnh', 'Bình chọn', 'Chốt chuyến đi', 'Đóng kèo'];
const stageIndex = { COLLECTING: 0, VOTING: 1, FINALIZED: 2, CLOSED: 3, CANCELLED: -1 };

export default function TripDashboard({
  data,
  showExpenses,
  busy,
  onReload,
}: {
  data: TripOverview;
  showExpenses: boolean;
  busy: boolean;
  onReload: () => void;
}) {
  const { trip, members } = data;

  return (
    <div className="trip-dashboard">
      <div className="room-tools">
        <Link className="room-back" href={data.role === 'ORGANIZER' ? '/trips' : '/'}>
          <TravelIcon name="chevron-left" size={17} />
          {data.role === 'ORGANIZER' ? 'Kèo của tôi' : 'Về trang chủ'}
        </Link>
        <TripInbox key={trip.id + data.me.id} data={data} />
      </div>
      <header className="trip-hero">
        <div className="trip-hero-content">
          <div className="trip-hero-top">
            <h1>{trip.name}</h1>
            <span className="tag" data-status={trip.status}>
              {statusLabels[trip.status]}
            </span>
          </div>
          <div className="trip-hero-bottom">
            <div className="trip-hero-meta">
              <p>
                <TravelIcon name="calendar" size={16} />
                {formatDay(trip.windowStart)} – {formatDay(trip.windowEnd)}
              </p>
              <p>
                <TravelIcon name="users" size={16} />
                {members.length} thành viên <span aria-hidden="true">·</span>{' '}
                {data.role === 'ORGANIZER' ? 'Bạn là người tổ chức' : 'Bạn là thành viên'}
              </p>
            </div>
            {!showExpenses && (
              <button
                type="button"
                className="secondary refresh-trips"
                title="Làm mới"
                aria-label="Làm mới"
                disabled={busy}
                aria-busy={busy}
                onClick={onReload}
              >
                <TravelIcon name="refresh" size={19} />
              </button>
            )}
          </div>
        </div>
        <div className="trip-hero-photo" aria-hidden="true">
          <Image src="/images/escape-coast.jpg" alt="" fill sizes="(max-width: 768px) 95vw, 35vw" />
        </div>
      </header>
    </div>
  );
}

export function TripOverviewProgress({ data, roomUrl }: { data: TripOverview; roomUrl: string }) {
  const { trip, members } = data;
  const current = stageIndex[trip.status];
  const declared = members.filter((member) => member.daysDeclared > 0).length;
  const joined = members.filter((member) => member.participation === 'JOINED').length;
  return (
    <div className="trip-overview-progress">
      <div className="trip-metrics" role="group" aria-label="Tình hình nhóm">
        <div>
          <p>
            <strong>{members.length}</strong>
            <span>Thành viên</span>
          </p>
        </div>
        <div>
          <p>
            <strong>
              {declared}
              <small>/{members.length}</small>
            </strong>
            <span>Đã chọn ngày rảnh</span>
          </p>
        </div>
        <div>
          <p>
            <strong>{current >= 2 ? joined : data.options.length}</strong>
            <span>{current >= 2 ? 'Đã xác nhận tham gia' : 'Phương án hiện có'}</span>
          </p>
        </div>
      </div>
      <section className="trip-journey" aria-label="Tiến trình và bước tiếp theo">
        {current >= 0 && <JourneyProgress step={current} />}
        {current >= 0 ? (
          <ol className="trip-stages" aria-label="Các bước chốt kèo">
            {stages.map((stage, index) => (
              <li
                key={stage}
                data-stage={index < current ? 'done' : index === current ? 'current' : 'upcoming'}
                aria-current={index === current ? 'step' : undefined}
              >
                <span className="trip-stage-number">
                  {index < current ? <TravelIcon name="check" size={17} /> : index + 1}
                </span>
                <span>
                  {stage}
                  {index === current && <small>{current === 3 ? 'Đã hoàn tất' : 'Đang ở bước này'}</small>}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="trip-cancelled">Kèo đã hủy · Tiến trình đã dừng</p>
        )}
        <TripTasks data={data} roomUrl={roomUrl} />
      </section>
    </div>
  );
}
