import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enumerateDays,
  filterTrips,
  sortTrips,
  formatWeekday,
  isWeekend,
  shiftDay,
  type TripSummary,
} from '../../src/lib/trip-ui.ts';

test('danh sách kèo: tìm không dấu, lọc trạng thái và sắp xếp ngày/tên ổn định, không đổi nguồn', () => {
  const trips: TripSummary[] = [
    { id: 'b', name: 'Biển 10', status: 'COLLECTING', windowStart: '2027-01-02', windowEnd: '2027-01-04' },
    { id: 'a', name: 'Đà Lạt', status: 'FINALIZED', windowStart: '2026-12-31', windowEnd: '2027-01-01' },
    { id: 'c', name: 'Biển 2', status: 'COLLECTING', windowStart: '2027-01-02', windowEnd: '2027-01-03' },
  ];
  assert.deepEqual(
    sortTrips(trips, 'START_ASC').map((t) => t.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    sortTrips(trips, 'START_DESC').map((t) => t.id),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    sortTrips(trips, 'NAME').map((t) => t.id),
    ['c', 'b', 'a'],
  );
  assert.deepEqual(
    filterTrips(trips, 'da lat', 'FINALIZED').map((t) => t.id),
    ['a'],
  );
  assert.equal(filterTrips(trips, 'da lat', 'COLLECTING').length, 0);
  assert.deepEqual(
    sortTrips(trips, 'DEFAULT').map((t) => t.id),
    ['b', 'a', 'c'],
  );
  assert.deepEqual(
    trips.map((t) => t.id),
    ['b', 'a', 'c'],
  );
});

test('lịch rảnh: cuối tuần qua ranh giới tháng và năm', () => {
  const days = enumerateDays('2026-12-31', '2027-01-04');
  assert.deepEqual(days.filter(isWeekend), ['2027-01-02', '2027-01-03']);
  assert.equal(formatWeekday('2027-01-02'), 'Thứ Bảy');
  assert.equal(formatWeekday('2027-01-03'), 'Chủ Nhật');
  assert.equal(isWeekend('2027-01-04'), false);
});

test('lịch rảnh: chỉ chọn ngày cuối tuần nằm trong khung, kể cả khung một ngày', () => {
  assert.deepEqual(enumerateDays('2026-12-07', '2026-12-11').filter(isWeekend), []);
  assert.deepEqual(enumerateDays('2026-12-12', '2026-12-12').filter(isWeekend), ['2026-12-12']);
  assert.deepEqual(enumerateDays('2026-12-13', '2026-12-12'), []);
});

test('lịch rảnh: đủ ngày trong năm nhuận, giới hạn khung 90 ngày', () => {
  assert.deepEqual(enumerateDays('2028-02-28', '2028-03-01'), ['2028-02-28', '2028-02-29', '2028-03-01']);
  const days = enumerateDays('2027-01-01', '2027-12-31');
  assert.equal(days.length, 90);
  assert.equal(days.at(-1), '2027-03-31');
});

test('giới hạn ngày kết thúc gồm cả ngày đầu, đúng qua năm mới và năm nhuận', () => {
  assert.equal(shiftDay('2026-12-31', 89), '2027-03-30');
  assert.equal(enumerateDays('2026-12-31', shiftDay('2026-12-31', 89)).length, 90);
  assert.equal(shiftDay('2028-02-28', 1), '2028-02-29');
  assert.equal(shiftDay('2028-02-28', 2), '2028-03-01');
});
