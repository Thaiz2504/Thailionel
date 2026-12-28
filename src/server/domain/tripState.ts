import { AppError } from '../errors.ts';

export type TripStatus = 'COLLECTING' | 'VOTING' | 'FINALIZED' | 'CLOSED' | 'CANCELLED';
export type TripCommand = 'OPEN_POLL' | 'CANCEL_POLL' | 'FINALIZE' | 'CLOSE' | 'CANCEL';

// Bảng chuyển trạng thái duy nhất. Mọi chuyển không có ở đây bị từ chối (tab 1, "Trạng thái và phân quyền").
const TRANSITIONS: Record<TripCommand, Partial<Record<TripStatus, TripStatus>>> = {
  OPEN_POLL: { COLLECTING: 'VOTING' },
  CANCEL_POLL: { VOTING: 'COLLECTING' },
  FINALIZE: { VOTING: 'FINALIZED' },
  CLOSE: { FINALIZED: 'CLOSED' },
  CANCEL: { COLLECTING: 'CANCELLED', VOTING: 'CANCELLED', FINALIZED: 'CANCELLED' },
};

export function nextStatus(from: TripStatus, command: TripCommand): TripStatus {
  const to = TRANSITIONS[command][from];
  if (!to) throw new AppError('ERR_STATE', `Không thể ${command} khi kèo ở ${from}.`);
  return to;
}

// BR-04: hạn còn hiệu lực khi giờ server nhỏ hơn hạn. Giờ luôn được truyền vào, không tự lấy.
export function isBeforeDeadline(now: Date, deadline: Date | null): boolean {
  return deadline !== null && now.getTime() < deadline.getTime();
}

// BR-06: chỉ tham gia được khi COLLECTING, VOTING, hoặc FINALIZED còn hạn xác nhận.
export function canJoin(status: TripStatus, confirmDeadline: Date | null, now: Date): boolean {
  if (status === 'COLLECTING' || status === 'VOTING') return true;
  if (status === 'FINALIZED') return isBeforeDeadline(now, confirmDeadline);
  return false;
}

// BR-09: chỉ sửa ngày rảnh và ngân sách khi COLLECTING hoặc VOTING.
export function canEditAvailability(status: TripStatus): boolean {
  return status === 'COLLECTING' || status === 'VOTING';
}

// BR-22: sau CLOSED hoặc CANCELLED chỉ đọc.
export function isReadOnly(status: TripStatus): boolean {
  return status === 'CLOSED' || status === 'CANCELLED';
}
