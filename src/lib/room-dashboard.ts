import type { TripOverview } from './trip-ui.ts';

export function roomNextStep(data: TripOverview): {
  title: string;
  description: string;
  label?: string;
  anchor?: string;
} {
  const can = (action: string) => data.allowedActions.includes(action);
  if (data.trip.status === 'CANCELLED')
    return {
      title: 'Kèo đã dừng lại',
      description: 'Kế hoạch đã hủy. Bạn có thể xem lại thông tin của nhóm.',
    };
  if (data.trip.status === 'CLOSED')
    return {
      title: 'Khép lại một chuyến đi',
      description: 'Kèo đã đóng. Thông tin chuyến đi và chi phí được giữ lại để đối chiếu.',
      label: 'Xem chi phí',
      anchor: '?tab=chi-phi',
    };
  if (data.trip.status === 'COLLECTING') {
    if (can('EDIT_AVAILABILITY') && data.me.availableDays.length === 0)
      return {
        title: 'Bắt đầu từ lịch của bạn',
        description: 'Đánh dấu ngày rảnh để cả nhóm tìm được thời điểm phù hợp.',
        label: 'Chọn ngày rảnh',
        anchor: '#availability',
      };
    if (can('OPEN_POLL'))
      return {
        title: 'Đến lúc đưa ra lựa chọn',
        description: 'Dựa vào lịch của nhóm, tạo 2–3 phương án để mọi người bình chọn.',
        label: 'Tạo phương án',
        anchor: '#open-poll',
      };
    if (can('EDIT_AVAILABILITY'))
      return {
        title: 'Lịch của bạn đã sẵn sàng',
        description: 'Bạn có thể cập nhật lịch và ngân sách trong lúc chờ người tổ chức mở bình chọn.',
        label: 'Xem lịch của tôi',
        anchor: '#availability',
      };
  }
  if (data.trip.status === 'VOTING') {
    if (can('VOTE') && !data.me.ballot)
      return {
        title: 'Một lá phiếu, gần nhau hơn',
        description: 'So sánh lịch và chi phí, rồi chọn những phương án bạn có thể tham gia.',
        label: 'Bình chọn ngay',
        anchor: '#poll-options',
      };
    if (can('FINALIZE'))
      return {
        title: 'Cùng chốt cuộc hẹn này',
        description: 'Xem kết quả bình chọn trước khi chọn phương án cuối cùng cho nhóm.',
        label: 'Xem phần chốt kèo',
        anchor: '#finalize',
      };
    return {
      title: data.me.ballot ? 'Đã lưu lựa chọn của bạn' : 'Nhóm đang bình chọn',
      description: 'Theo dõi các phương án và chờ người tổ chức chốt kế hoạch.',
      label: 'Xem phương án',
      anchor: '#poll-options',
    };
  }
  if (data.trip.status === 'FINALIZED') {
    if (
      can('SET_PARTICIPATION') &&
      data.me.participation === 'PENDING' &&
      data.trip.confirmDeadline &&
      Date.parse(data.serverTime) < Date.parse(data.trip.confirmDeadline)
    )
      return {
        title: 'Hẹn gặp bạn trong chuyến đi',
        description: 'Phương án đã chốt. Xác nhận tham gia để nhóm biết bạn sẽ đi cùng.',
        label: 'Xem và xác nhận',
        anchor: '#final-plan',
      };
    return {
      title: data.me.participation === 'JOINED' ? 'Bạn đã có mặt trong đội hình' : 'Kế hoạch đã được chốt',
      description: 'Xem lại lịch trình, trạng thái tham gia và theo dõi các khoản chi của nhóm.',
      label: 'Xem kế hoạch',
      anchor: '#final-plan',
    };
  }
  return {
    title: 'Cùng nhau lên kế hoạch',
    description: 'Theo dõi thông tin và các bước tiếp theo của chuyến đi tại đây.',
  };
}
