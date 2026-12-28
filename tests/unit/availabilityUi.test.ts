import test from 'node:test';
import assert from 'node:assert/strict';
import { busiestDays, groupAvailability } from '../../src/lib/availability-ui.ts';
import type { TripOverview } from '../../src/lib/trip-ui.ts';

const trip: TripOverview['trip'] = {
  id: 'trip',
  name: 'Đi chơi',
  status: 'COLLECTING',
  windowStart: '2026-12-11',
  windowEnd: '2026-12-14',
  version: 1,
  finalOptionId: null,
  voteDeadline: null,
  confirmDeadline: null,
};

test('lịch nhóm đủ ngày trong khung, ngày chưa khai bằng 0 và bỏ dữ liệu ngoài khung', () => {
  const days = groupAvailability({
    trip,
    availabilityByDay: [
      { day: '2026-12-10', count: 20 },
      { day: '2026-12-12', count: 3 },
    ],
  });
  assert.deepEqual(days, [
    { day: '2026-12-11', count: 0, weekend: false },
    { day: '2026-12-12', count: 3, weekend: true },
    { day: '2026-12-13', count: 0, weekend: true },
    { day: '2026-12-14', count: 0, weekend: false },
  ]);
});

test('ngày nổi bật xếp theo số người rồi ngày, không sửa nguồn hay gợi ý ngày 0 người', () => {
  const days = groupAvailability({
    trip,
    availabilityByDay: [
      { day: '2026-12-11', count: 2 },
      { day: '2026-12-12', count: 3 },
      { day: '2026-12-13', count: 3 },
    ],
  });
  const original = structuredClone(days);
  assert.deepEqual(
    busiestDays(days).map((item) => item.day),
    ['2026-12-12', '2026-12-13', '2026-12-11'],
  );
  assert.deepEqual(
    busiestDays(
      days.filter((day) => day.weekend),
      1,
    ).map((item) => item.day),
    ['2026-12-12'],
  );
  assert.deepEqual(days, original);
  assert.deepEqual(busiestDays(groupAvailability({ trip, availabilityByDay: [] })), []);
});
