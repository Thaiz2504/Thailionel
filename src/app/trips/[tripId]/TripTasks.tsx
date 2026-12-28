import Link from 'next/link';
import TravelIcon from '../../components/TravelIcon.tsx';
import { roomNextStep } from '../../../lib/room-dashboard.ts';
import { deadlineState, tripTasks } from '../../../lib/trip-tasks.ts';
import { formatInstant, type TripOverview } from '../../../lib/trip-ui.ts';

export default function TripTasks({ data, roomUrl }: { data: TripOverview; roomUrl: string }) {
  const tasks = tripTasks(data);
  const next = roomNextStep(data);
  const deadline =
    data.trip.status === 'VOTING'
      ? data.trip.voteDeadline
      : data.trip.status === 'FINALIZED'
        ? data.trip.confirmDeadline
        : null;
  const timing = deadlineState(deadline, data.serverTime);
  return (
    <div className="trip-task-area" role="group" aria-label="Nhắc việc trong kèo">
      {timing && deadline && (
        <div className="task-deadline" data-urgent={timing.urgent} data-expired={timing.expired}>
          <TravelIcon name="calendar" size={16} />
          <div>
            <strong>
              {data.trip.status === 'VOTING' ? 'Hạn bình chọn' : 'Hạn xác nhận'} · {timing.label}
            </strong>
            <span>{formatInstant(deadline)} (giờ Việt Nam)</span>
          </div>
        </div>
      )}
      {tasks.length > 0 ? (
        <>
          <h2 className="trip-task-heading">
            Việc của bạn <span>{tasks.length}</span>
          </h2>
          <ul className="trip-task-list">
            {tasks.map((task) => (
              <li key={task.id} data-task={task.id} data-urgent={task.urgent}>
                <div>
                  <strong>{task.title}</strong>
                  <p className="small muted">{task.detail}</p>
                </div>
                <Link href={roomUrl + task.anchor}>
                  {task.label}
                  <TravelIcon name="arrow" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="trip-next">
          <div>
            <h2>{next.title}</h2>
            <p className="muted small">{next.description}</p>
          </div>
          {next.anchor && (
            <Link className="button" href={roomUrl + next.anchor}>
              {next.label}
              <TravelIcon name="arrow" size={18} />
            </Link>
          )}
        </div>
      )}
      {timing && (
        <p className="small muted task-clock-note">Thời gian tính theo dữ liệu server ở lần tải gần nhất.</p>
      )}
    </div>
  );
}
