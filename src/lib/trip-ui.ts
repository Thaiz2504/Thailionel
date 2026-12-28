import type { TripStatus } from '../server/domain/tripState.ts';

export type TripSummary = {
  id: string;
  name: string;
  status: TripStatus;
  windowStart: string;
  windowEnd: string;
};

export type Participation = 'PENDING' | 'JOINED' | 'WITHDRAWN';

export type TripOverview = {
  serverTime: string;
  trip: TripSummary & {
    version: number;
    voteDeadline: string | null;
    confirmDeadline: string | null;
    finalOptionId: string | null;
  };
  role: 'ORGANIZER' | 'MEMBER';
  itinerary?: import('../server/application/itinerary.ts').Stop[];
  me: {
    id: string;
    participation: Participation;
    budgetVnd: number | null;
    availableDays: string[];
    ballot: { optionIds: string[]; noneOfThem: boolean } | null;
    recoveryNotice: boolean;
  };
  members: {
    id: string;
    displayName: string;
    isOrganizer: boolean;
    participation: Participation;
    daysDeclared: number;
    budgetVnd?: number | null;
    canRecover?: boolean;
    canRemove?: boolean;
  }[];
  suggestedDates?: { start: string; end: string; duration: number; count: number }[];
  availabilityByDay: { day: string; count: number }[];
  options: {
    id: string;
    title: string;
    destination: string;
    startDate: string;
    endDate: string;
    estCostVnd: number;
    note: string | null;
  }[];
  tally: { perOption: Record<string, number>; none: number; total: number } | null;
  voters?: { member_id: string; none_of_them: boolean; option_ids: string[] }[];
  recentActivity?: { id: string; action: string; createdAt: string; actorName: string }[];
  notifications?: import('../shared/notifications.ts').TripUpdate[];
  allowedActions: string[];
};

export const statusLabels: Record<TripStatus, string> = {
  COLLECTING: 'Đang lấy lịch rảnh',
  VOTING: 'Đang bình chọn',
  FINALIZED: 'Đã chốt',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã hủy',
};

export type TripStatusFilter = TripSummary['status'] | 'ALL';
export type TripSort = 'DEFAULT' | 'START_ASC' | 'START_DESC' | 'NAME';
const tripNameOrder = new Intl.Collator('vi', { sensitivity: 'base', numeric: true });

export function sortTrips(trips: TripSummary[], order: TripSort): TripSummary[] {
  const sorted = [...trips];
  if (order === 'START_ASC') sorted.sort((a, b) => a.windowStart.localeCompare(b.windowStart));
  else if (order === 'START_DESC') sorted.sort((a, b) => b.windowStart.localeCompare(a.windowStart));
  else if (order === 'NAME') sorted.sort((a, b) => tripNameOrder.compare(a.name, b.name));
  return sorted;
}

const searchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();

export function filterTrips(trips: TripSummary[], query: string, status: TripStatusFilter): TripSummary[] {
  const words = searchText(query).split(/\s+/).filter(Boolean);
  return trips.filter((trip) => {
    if (status !== 'ALL' && trip.status !== status) return false;
    const name = searchText(trip.name);
    return words.every((word) => name.includes(word));
  });
}

export const participationLabels: Record<Participation, string> = {
  PENDING: 'Chưa xác nhận',
  JOINED: 'Tham gia',
  WITHDRAWN: 'Đã rút',
};

const vn = 'Asia/Ho_Chi_Minh';
const dayLabel = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});
const weekdayLabel = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', timeZone: 'UTC' });
const instantLabel = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: vn,
});
const dateInput = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: vn,
});
const timeInput = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: vn,
});
const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export const formatDay = (s: string) => dayLabel.format(new Date(s + 'T00:00:00Z'));
export const formatWeekday = (s: string) => weekdayLabel.format(new Date(s + 'T00:00:00Z'));
export const isWeekend = (s: string) => [0, 6].includes(new Date(s + 'T00:00:00Z').getUTCDay());
export const formatInstant = (s: string) => instantLabel.format(new Date(s));
export const formatMoney = (n: number) => money.format(n);
export const todayInput = () => dateInput.format(new Date());
export const deadlineInput = (time: string, hours = 24) => {
  const d = new Date(new Date(time).getTime() + hours * 3_600_000);
  return dateInput.format(d) + 'T' + timeInput.format(d);
};
export const vnDeadline = (time: string) => time + '+07:00';

export function shiftDay(day: string, offset: number): string {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function enumerateDays(start: string, end: string): string[] {
  const first = Date.parse(start + 'T00:00:00Z');
  const last = Date.parse(end + 'T00:00:00Z');
  const count = Math.max(0, Math.min(90, (last - first) / 86_400_000 + 1));
  return Array.from({ length: count }, (_, i) => new Date(first + i * 86_400_000).toISOString().slice(0, 10));
}
