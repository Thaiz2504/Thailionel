import { PrivacyAction } from '../../components/PrivacyAction.tsx';
import { formatDay, formatMoney, participationLabels, type TripOverview } from '../../../lib/trip-ui.ts';

export default function MyTripData({
  data,
  endpoint,
  busy,
  onBusy,
  onComplete,
}: {
  data: TripOverview;
  endpoint: string;
  busy: boolean;
  onBusy: (value: boolean) => void;
  onComplete: () => void;
}) {
  const { me } = data;
  const name = data.members.find((member) => member.id === me.id)?.displayName;
  const choices = data.options
    .filter((option) => me.ballot?.optionIds.includes(option.id))
    .map((option) => option.title);
  const ballotLabel = me.ballot?.noneOfThem
    ? 'Không đi được phương án nào'
    : choices.join(', ') || 'Chưa bình chọn';

  return (
    <details className="panel privacy-panel">
      <summary>Dữ liệu của tôi</summary>
      <p className="privacy-description">Xem lại hồ sơ của bạn trong kèo và các lựa chọn đã lưu.</p>
      <dl className="privacy-data">
        {name && (
          <>
            <dt>Tên hiển thị</dt>
            <dd>{name}</dd>
          </>
        )}
        <dt>Tham gia</dt>
        <dd>{participationLabels[me.participation]}</dd>
        <dt>Lịch rảnh</dt>
        <dd>{me.availableDays.map(formatDay).join(', ') || 'Chưa chọn ngày'}</dd>
        <dt>Ngân sách</dt>
        <dd>{me.budgetVnd === null ? 'Chưa nhập' : formatMoney(me.budgetVnd)}</dd>
        <dt>Phiếu bình chọn</dt>
        <dd>{ballotLabel}</dd>
      </dl>
      <PrivacyAction
        kind="member"
        endpoint={endpoint + '/me/anonymize'}
        busy={busy}
        onBusy={onBusy}
        onComplete={onComplete}
      />
    </details>
  );
}
