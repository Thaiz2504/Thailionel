import type { TripOverview } from './trip-ui.ts';

export type TripTask = {
  id: string;
  title: string;
  detail: string;
  anchor: string;
  label: string;
  urgent: boolean;
};

export function deadlineState(deadline: string | null, serverTime: string) {
  if (!deadline) return null;
  const remainingMs = Date.parse(deadline) - Date.parse(serverTime);
  if (!Number.isFinite(remainingMs)) return null;
  if (remainingMs <= 0) return { expired: true, urgent: false, label: 'Đã hết hạn' };
  const minutes = Math.ceil(remainingMs / 60_000),
    hours = Math.floor(minutes / 60),
    days = Math.floor(hours / 24);
  const label =
    minutes < 60
      ? `Còn ${minutes} phút`
      : hours < 24
        ? `Còn ${hours} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`
        : `Còn ${days} ngày${hours % 24 ? ` ${hours % 24} giờ` : ''}`;
  return { expired: false, urgent: remainingMs <= 3_600_000, label };
}

export function tripTasks(data: TripOverview): TripTask[] {
  const tasks: TripTask[] = [];
  const can = (action: string) => data.allowedActions.includes(action);
  if (data.me.recoveryNotice)
    tasks.push({
      id: 'recovery',
      title: 'Kiểm tra thông báo khôi phục',
      detail: 'Người tổ chức đã tạo link khôi phục và thu hồi các phiên cũ của bạn.',
      anchor: '#recovery-notice',
      label: 'Xem thông báo',
      urgent: false,
    });
  if (data.trip.status === 'CLOSED' || data.trip.status === 'CANCELLED') return tasks;
  if (
    can('EDIT_AVAILABILITY') &&
    data.me.availableDays.length === 0 &&
    ['COLLECTING', 'VOTING'].includes(data.trip.status)
  ) {
    tasks.push({
      id: 'availability',
      title: 'Kiểm tra lịch rảnh',
      detail: 'Bạn chưa đánh dấu ngày rảnh trong khung này. Chỉ chọn những ngày bạn thực sự có thể đi.',
      anchor: '#availability',
      label: 'Xem lịch của tôi',
      urgent: false,
    });
  }
  if (data.trip.status === 'COLLECTING' && data.role === 'ORGANIZER' && can('OPEN_POLL'))
    tasks.push({
      id: 'open-poll',
      title: 'Chuẩn bị phương án cho nhóm',
      detail: 'Tạo 2–3 phương án từ lịch nhóm để mọi người bình chọn.',
      anchor: '#open-poll',
      label: 'Soạn phương án',
      urgent: false,
    });
  if (data.trip.status === 'VOTING') {
    const deadline = deadlineState(data.trip.voteDeadline, data.serverTime);
    if (can('VOTE') && !data.me.ballot && deadline && !deadline.expired)
      tasks.unshift({
        id: 'vote',
        title: 'Gửi lựa chọn của bạn',
        detail: 'Chọn các phương án phù hợp hoặc báo không đi được phương án nào.',
        anchor: '#poll-options',
        label: 'Bình chọn',
        urgent: deadline.urgent,
      });
    if (data.role === 'ORGANIZER' && can('FINALIZE') && data.tally) {
      tasks.push(
        data.tally.total > 0
          ? {
              id: 'finalize',
              title: 'Xem kết quả và chốt kế hoạch',
              detail: 'Kiểm tra phiếu của nhóm trước khi chọn phương án cuối cùng.',
              anchor: '#finalize',
              label: 'Xem phần chốt kèo',
              urgent: false,
            }
          : {
              id: 'no-ballot',
              title: 'Chưa có phiếu để chốt',
              detail: 'Cần ít nhất một phiếu hợp lệ trước khi chốt phương án.',
              anchor: '#poll-options',
              label: 'Xem phương án',
              urgent: false,
            },
      );
    }
  }
  if (data.trip.status === 'FINALIZED' && can('SET_PARTICIPATION') && data.me.participation === 'PENDING') {
    const deadline = deadlineState(data.trip.confirmDeadline, data.serverTime);
    if (deadline && !deadline.expired)
      tasks.unshift({
        id: 'confirm',
        title: 'Xác nhận bạn có đi cùng không',
        detail: 'Phương án đã chốt. Mở kế hoạch và cập nhật trạng thái tham gia.',
        anchor: '#final-plan',
        label: 'Xem và xác nhận',
        urgent: deadline.urgent,
      });
  }
  return tasks;
}
