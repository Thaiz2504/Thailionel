import test from 'node:test';
import assert from 'node:assert/strict';
import { tripCalendar, tripPlanText } from '../../src/lib/trip-export.ts';
import type { TripOverview } from '../../src/lib/trip-ui.ts';

function room(): TripOverview {
  return {
    serverTime: '2026-12-09T10:30:25.123Z',
    trip: {
      id: 'trip-1',
      name: 'Đi chơi',
      status: 'FINALIZED',
      version: 4,
      windowStart: '2028-02-28',
      windowEnd: '2028-03-01',
      finalOptionId: 'option-1',
      voteDeadline: null,
      confirmDeadline: null,
    },
    options: [
      {
        id: 'option-1',
        title: 'Đi Đà Lạt',
        destination: 'Đà Lạt',
        startDate: '2028-02-28',
        endDate: '2028-02-29',
        estCostVnd: 500000,
        note: null,
      },
    ],
    role: 'MEMBER',
    me: {
      id: 'private-id',
      budgetVnd: 987654321,
      availableDays: [],
      ballot: null,
      participation: 'JOINED',
      recoveryNotice: false,
    },
    members: [
      {
        id: 'private-id',
        displayName: 'Tên riêng tư',
        isOrganizer: false,
        participation: 'JOINED',
        daysDeclared: 0,
      },
    ],
    availabilityByDay: [],
    tally: null,
    allowedActions: [],
  };
}

test('lịch cả ngày tính đủ ngày cuối và qua ngày nhuận; UID ổn định và DTSTAMP ở UTC', () => {
  const data = room();
  const calendar = tripCalendar(data)!;
  assert.ok(calendar.includes('DTSTART;VALUE=DATE:20280228\r\n'));
  assert.ok(calendar.includes('DTEND;VALUE=DATE:20280301\r\n'));
  assert.ok(calendar.includes('DTSTAMP:20261209T103025Z\r\n'));
  assert.ok(calendar.includes('UID:trip-1@chot-keo\r\n'));
  assert.ok(calendar.includes('SEQUENCE:4\r\n'));
  data.options[0]!.startDate = '2026-12-31';
  data.options[0]!.endDate = '2026-12-31';
  assert.ok(tripCalendar(data)!.includes('DTEND;VALUE=DATE:20270101\r\n'));
});

test('tên/ghi chú Unicode dài được gấp đúng 75 byte, thoát ký tự và không tạo thêm sự kiện', () => {
  const data = room();
  data.trip.name = 'Cùng đi Đà Lạt 🌲 '.repeat(10);
  data.options[0]!.destination = 'Đà Lạt, Lâm Đồng; Việt Nam\\nhóm';
  data.options[0]!.note = 'Gặp nhau\r\nEND:VEVENT\r\nBEGIN:VEVENT';
  const calendar = tripCalendar(data)!;
  for (const line of calendar.split('\r\n')) assert.ok(Buffer.byteLength(line, 'utf8') <= 75);
  const unfolded = calendar.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('SUMMARY:' + data.trip.name));
  assert.ok(unfolded.includes('LOCATION:Đà Lạt\\, Lâm Đồng\\; Việt Nam\\\\nhóm'));
  assert.equal(unfolded.split('\r\nBEGIN:VEVENT\r\n').length - 1, 1);
  assert.equal(unfolded.includes('\uFFFD'), false);
});

test('tóm tắt và lịch chỉ chứa kế hoạch, không tự thêm ngân sách hay danh sách thành viên', () => {
  const data = room();
  for (const output of [tripPlanText(data)!, tripCalendar(data)!]) {
    assert.ok(output.includes('Đà Lạt'));
    assert.equal(output.includes('987654321'), false);
    assert.equal(output.includes('Tên riêng tư'), false);
    assert.equal(output.includes('private-id'), false);
  }
});

test('chỉ xuất phương án đã chốt còn hiệu lực; kèo đóng vẫn xem lại được', () => {
  const data = room();
  for (const status of ['COLLECTING', 'VOTING', 'CANCELLED'] as const) {
    data.trip.status = status;
    assert.equal(tripCalendar(data), null);
    assert.equal(tripPlanText(data), null);
  }
  data.trip.status = 'CLOSED';
  assert.ok(tripCalendar(data));
  data.trip.finalOptionId = 'missing';
  assert.equal(tripCalendar(data), null);
});
