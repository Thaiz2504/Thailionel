import { compareOptionWithMe } from '../../../lib/poll-ui.ts';
import { formatDay, formatMoney, type TripOverview } from '../../../lib/trip-ui.ts';

export default function PollOptionFit({
  option,
  me,
}: {
  option: TripOverview['options'][number];
  me: TripOverview['me'];
}) {
  const fit = compareOptionWithMe(option, me);
  const difference = fit.budgetDifferenceVnd;

  return (
    <div className="option-fit" role="group" aria-label="Đối chiếu với dữ liệu của bạn">
      <p className="small">
        <strong>Với lịch và ngân sách của bạn</strong>
      </p>
      <p className="small">
        {!fit.hasAvailability
          ? 'Chưa có ngày rảnh đã lưu để đối chiếu.'
          : fit.missingDays.length === 0
            ? `Trùng đủ ${fit.totalDays} ngày rảnh đã lưu.`
            : `Trùng ${fit.matchingDays}/${fit.totalDays} ngày rảnh đã lưu.`}
      </p>
      {fit.hasAvailability && fit.missingDays.length > 0 && (
        <details className="small">
          <summary>Xem {fit.missingDays.length} ngày chưa đánh dấu rảnh</summary>
          <ul className="plain-list">
            {fit.missingDays.map((day) => (
              <li key={day}>{formatDay(day)}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="small">
        {difference === null
          ? 'Chưa có ngân sách đã lưu để đối chiếu.'
          : difference > 0
            ? `Vượt ngân sách ${formatMoney(difference)}/người.`
            : difference === 0
              ? 'Vừa đúng ngân sách của bạn.'
              : `Thấp hơn ngân sách ${formatMoney(-difference)}/người.`}
      </p>
    </div>
  );
}
