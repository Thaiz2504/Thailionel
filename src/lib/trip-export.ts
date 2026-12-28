import {
  formatDay,
  formatInstant,
  formatMoney,
  shiftDay,
  statusLabels,
  type TripOverview,
} from './trip-ui.ts';

export function finalPlan(data: TripOverview) {
  if (data.trip.status !== 'FINALIZED' && data.trip.status !== 'CLOSED') return undefined;
  return data.options.find((option) => option.id === data.trip.finalOptionId);
}

export function tripPlanText(data: TripOverview): string | null {
  const option = finalPlan(data);
  if (!option) return null;
  return [
    `CHỐT KÈO · ${data.trip.name}`,
    statusLabels[data.trip.status],
    `Phương án: ${option.title}`,
    `Điểm đến: ${option.destination}`,
    `Ngày đi: ${formatDay(option.startDate)} – ${formatDay(option.endDate)}`,
    `Dự trù: ${formatMoney(option.estCostVnd)}/người`,
    ...(option.note ? [`Ghi chú: ${option.note}`] : []),
    ...(data.trip.confirmDeadline
      ? [`Hạn xác nhận: ${formatInstant(data.trip.confirmDeadline)} (giờ Việt Nam)`]
      : []),
    'Mở phòng kèo để kiểm tra thông tin mới nhất.',
  ].join('\n');
}

const calendarText = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');

// RFC 5545: gấp dòng theo 75 byte UTF-8, giữ nguyên từng ký tự Unicode.
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let result = '',
    width = 0;
  for (const character of line) {
    const length = encoder.encode(character).length;
    if (width + length > 75) {
      result += '\r\n ';
      width = 1;
    }
    result += character;
    width += length;
  }
  return result;
}

export function tripCalendar(data: TripOverview): string | null {
  const option = finalPlan(data);
  if (!option) return null;
  const stamp = new Date(data.serverTime)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Chot Keo//Trip Planner//VI',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${calendarText(data.trip.id)}@chot-keo`,
      `DTSTAMP:${stamp}`,
      `SEQUENCE:${data.trip.version}`,
      `DTSTART;VALUE=DATE:${option.startDate.replace(/-/g, '')}`,
      // DTEND không bao gồm ngày cuối: chuyến đi một ngày kết thúc vào ngày kế tiếp.
      `DTEND;VALUE=DATE:${shiftDay(option.endDate, 1).replace(/-/g, '')}`,
      `SUMMARY:${calendarText(data.trip.name + ' · ' + option.title)}`,
      `LOCATION:${calendarText(option.destination)}`,
      `DESCRIPTION:${calendarText(tripPlanText(data)!)}`,
      'STATUS:CONFIRMED',
      'TRANSP:OPAQUE',
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .map(foldLine)
      .join('\r\n') + '\r\n'
  );
}
