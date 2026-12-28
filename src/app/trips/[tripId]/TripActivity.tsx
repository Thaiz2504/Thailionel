import { activityLabel } from '../../../lib/activity-ui.ts';
import { formatInstant, type TripOverview } from '../../../lib/trip-ui.ts';

export default function TripActivity({ data }: { data: TripOverview }) {
  if (data.role !== 'ORGANIZER' || !data.recentActivity) return null;
  return (
    <details className="panel activity-panel">
      <summary>Hoạt động gần đây</summary>
      <p className="small muted">Tối đa 30 hoạt động mới nhất · Chỉ người tổ chức xem được.</p>
      {data.recentActivity.length === 0 ? (
        <p className="small muted">Chưa có hoạt động.</p>
      ) : (
        <ol className="activity-list">
          {data.recentActivity.map((item) => (
            <li key={item.id}>
              <strong>{activityLabel(item.action)}</strong>
              <span>{item.actorName}</span>
              <time dateTime={item.createdAt}>{formatInstant(item.createdAt)} (giờ Việt Nam)</time>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
