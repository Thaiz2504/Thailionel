import test from 'node:test';
import assert from 'node:assert/strict';
import { deadlineState, tripTasks } from '../../src/lib/trip-tasks.ts';
import type { TripOverview } from '../../src/lib/trip-ui.ts';

function room(): TripOverview {
  return {
    serverTime: '2026-12-09T10:00:00Z',
    trip: {
      id: 'trip',
      name: 'Đi chơi',
      status: 'VOTING',
      windowStart: '2026-12-10',
      windowEnd: '2026-12-12',
      version: 1,
      voteDeadline: '2026-12-09T11:00:00Z',
      confirmDeadline: '2026-12-09T11:00:00Z',
      finalOptionId: null,
    },
    role: 'MEMBER',
    me: {
      id: 'me',
      participation: 'PENDING',
      budgetVnd: null,
      availableDays: ['2026-12-10'],
      ballot: null,
      recoveryNotice: false,
    },
    members: [],
    options: [],
    tally: null,
    availabilityByDay: [],
    allowedActions: ['VOTE'],
  };
}

test('nhắc bỏ phiếu cần quyền và còn hạn; phiếu không đi vẫn là đã bỏ phiếu', () => {
  const data = room();
  assert.equal(tripTasks(data).find((task) => task.id === 'vote')?.urgent, true);
  data.me.ballot = { optionIds: [], noneOfThem: true };
  assert.equal(tripTasks(data).length, 0);
  data.me.ballot = null;
  data.trip.voteDeadline = data.serverTime;
  assert.equal(tripTasks(data).length, 0);
  data.trip.voteDeadline = '2026-12-09T11:00:00Z';
  data.allowedActions = [];
  assert.equal(tripTasks(data).length, 0);
});

test('chỉ người tổ chức được nhắc mở/chốt; không suy luận phiếu từ dữ liệu bị ẩn', () => {
  const data = room();
  data.allowedActions = ['FINALIZE'];
  data.tally = { total: 1, none: 0, perOption: {} };
  assert.equal(tripTasks(data).length, 0);
  data.role = 'ORGANIZER';
  assert.equal(tripTasks(data)[0]?.id, 'finalize');
  data.tally = null;
  assert.equal(tripTasks(data).length, 0);
  data.tally = { total: 0, none: 0, perOption: {} };
  assert.equal(tripTasks(data)[0]?.id, 'no-ballot');
  data.trip.status = 'COLLECTING';
  data.allowedActions = ['OPEN_POLL'];
  assert.equal(tripTasks(data)[0]?.id, 'open-poll');
});

test('nhắc xác nhận chỉ dành cho người chưa trả lời, không nhắc sau hạn hoặc kèo đã kết thúc', () => {
  const data = room();
  data.trip.status = 'FINALIZED';
  data.allowedActions = ['SET_PARTICIPATION'];
  assert.equal(tripTasks(data)[0]?.id, 'confirm');
  data.me.participation = 'WITHDRAWN';
  assert.equal(tripTasks(data).length, 0);
  data.me.participation = 'JOINED';
  assert.equal(tripTasks(data).length, 0);
  data.me.participation = 'PENDING';
  data.trip.confirmDeadline = data.serverTime;
  assert.equal(tripTasks(data).length, 0);
  for (const status of ['CLOSED', 'CANCELLED'] as const) {
    data.trip.status = status;
    data.allowedActions = ['VOTE', 'EDIT_AVAILABILITY', 'OPEN_POLL'];
    assert.equal(tripTasks(data).length, 0);
  }
});

test('lịch rảnh trống chỉ được mô tả là chưa đánh dấu; thông báo khôi phục có đích đúng', () => {
  const data = room();
  data.me.availableDays = [];
  data.me.recoveryNotice = true;
  data.allowedActions = ['EDIT_AVAILABILITY'];
  assert.ok(
    tripTasks(data).some((task) => task.id === 'availability' && task.detail.includes('chưa đánh dấu')),
  );
  assert.equal(tripTasks(data).find((task) => task.id === 'recovery')?.anchor, '#recovery-notice');
});

test('hạn dùng giờ server, nhận diện đúng biên một giờ và thời điểm hết hạn', () => {
  const time = '2026-12-09T10:00:00Z';
  assert.deepEqual(deadlineState(time, time), { expired: true, urgent: false, label: 'Đã hết hạn' });
  assert.equal(deadlineState('2026-12-09T11:00:00Z', time)?.urgent, true);
  assert.equal(deadlineState('2026-12-09T11:00:01Z', time)?.urgent, false);
  assert.equal(deadlineState('2026-12-09T10:00:01Z', time)?.label, 'Còn 1 phút');
  assert.equal(deadlineState('2026-12-10T11:00:00Z', time)?.label, 'Còn 1 ngày 1 giờ');
  assert.equal(deadlineState(null, time), null);
  assert.equal(deadlineState('bad', time), null);
});
