import test from 'node:test';
import assert from 'node:assert/strict';
import { roomNextStep } from '../../src/lib/room-dashboard.ts';
import type { TripOverview } from '../../src/lib/trip-ui.ts';

function room(status: TripOverview['trip']['status'], allowedActions: string[]): TripOverview {
  return {
    serverTime: '2026-12-09T10:00:00Z',
    trip: {
      id: 'trip',
      name: 'Đi chơi',
      status,
      windowStart: '2026-12-10',
      windowEnd: '2026-12-12',
      version: 1,
      voteDeadline: null,
      confirmDeadline: '2026-12-10T10:00:00Z',
      finalOptionId: null,
    },
    role: 'MEMBER',
    me: {
      id: 'me',
      participation: 'PENDING',
      budgetVnd: null,
      availableDays: [],
      ballot: null,
      recoveryNotice: false,
    },
    members: [],
    options: [],
    tally: null,
    availabilityByDay: [],
    allowedActions,
  };
}

test('bước tiếp theo ưu tiên khai lịch rồi mới tạo phương án khi có quyền', () => {
  const data = room('COLLECTING', ['EDIT_AVAILABILITY', 'OPEN_POLL']);
  assert.equal(roomNextStep(data).anchor, '#availability');
  data.me.availableDays = ['2026-12-10'];
  assert.equal(roomNextStep(data).anchor, '#open-poll');
  data.allowedActions = ['EDIT_AVAILABILITY'];
  assert.equal(roomNextStep(data).anchor, '#availability');
  data.allowedActions = [];
  assert.equal(roomNextStep(data).anchor, undefined);
});

test('người tổ chức được nhắc bỏ phiếu trước khi chốt; phiếu không đi vẫn tính đã lưu', () => {
  const data = room('VOTING', ['VOTE', 'FINALIZE']);
  assert.equal(roomNextStep(data).anchor, '#poll-options');
  data.me.ballot = { optionIds: [], noneOfThem: true };
  assert.equal(roomNextStep(data).anchor, '#finalize');
  data.allowedActions = ['VOTE'];
  assert.equal(roomNextStep(data).title, 'Đã lưu lựa chọn của bạn');
  assert.equal(roomNextStep(data).anchor, '#poll-options');
});

test('xác nhận chỉ được nhắc khi còn hạn, chưa xác nhận và có quyền', () => {
  const data = room('FINALIZED', ['SET_PARTICIPATION']);
  assert.equal(roomNextStep(data).label, 'Xem và xác nhận');
  data.trip.confirmDeadline = data.serverTime;
  assert.equal(roomNextStep(data).label, 'Xem kế hoạch');
  data.trip.confirmDeadline = '2026-12-10T10:00:00Z';
  data.me.participation = 'JOINED';
  assert.equal(roomNextStep(data).label, 'Xem kế hoạch');
  data.me.participation = 'WITHDRAWN';
  assert.equal(roomNextStep(data).label, 'Xem kế hoạch');
  data.me.participation = 'PENDING';
  data.allowedActions = [];
  assert.equal(roomNextStep(data).label, 'Xem kế hoạch');
});

test('kèo đã hủy hoặc đóng không đề xuất thao tác ghi dù dữ liệu quyền cũ vẫn còn', () => {
  assert.equal(roomNextStep(room('CANCELLED', ['OPEN_POLL'])).anchor, undefined);
  assert.equal(roomNextStep(room('CLOSED', ['SET_PARTICIPATION'])).anchor, '?tab=chi-phi');
});
