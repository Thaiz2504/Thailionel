import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultPreparation,
  MAX_PREPARATION_ITEMS,
  parsePreparation,
  preparationText,
  withBeachPreparation,
} from '../../src/lib/trip-preparation.ts';
import { clearFormDrafts, draftKey } from '../../src/lib/form-draft.ts';

test('mỗi danh sách gợi ý có trạng thái riêng, giữ trạng thái qua đọc bản lưu', () => {
  const first = defaultPreparation(),
    second = defaultPreparation();
  first[0]!.done = true;
  assert.equal(second[0]!.done, false);
  assert.deepEqual(parsePreparation(JSON.stringify({ version: 1, items: first })), first);
  assert.deepEqual(parsePreparation(JSON.stringify({ version: 1, items: [] })), []);
});

test('bản lưu hỏng, trùng ID, quá dài và trạng thái sai đều bị từ chối', () => {
  const row = { id: 'custom', label: 'Máy ảnh', done: false };
  for (const raw of [
    null,
    '',
    'null',
    '{',
    '{}',
    JSON.stringify({ version: 2, items: [] }),
    JSON.stringify({ version: 1, items: [row, row] }),
    ...[
      { ...row, label: ' ' },
      { ...row, label: 'x'.repeat(121) },
      { ...row, label: 'Giấy tờ\n[x] Việc khác' },
      { ...row, id: '../../other' },
      { ...row, done: 'false' },
      null,
    ].map((item) => JSON.stringify({ version: 1, items: [item] })),
    JSON.stringify({
      version: 1,
      items: Array.from({ length: 31 }, (_, index) => ({ ...row, id: 'item-' + index })),
    }),
  ])
    assert.equal(parsePreparation(raw), null);
});

test('đồ đi biển không bị thêm trùng, giữ dấu đã xong và giới hạn số việc', () => {
  const first = withBeachPreparation(defaultPreparation());
  first.find((item) => item.id === 'beach-swim')!.done = true;
  assert.deepEqual(withBeachPreparation(first), first);
  const full = Array.from({ length: MAX_PREPARATION_ITEMS - 1 }, (_, index) => ({
    id: 'item-' + index,
    label: 'Việc ' + index,
    done: false,
  }));
  assert.equal(withBeachPreparation(full).length, MAX_PREPARATION_ITEMS);
  assert.equal(full.length, MAX_PREPARATION_ITEMS - 1);
});

test('tệp chuẩn bị chứa tên chuyến, tiến độ và trạng thái từng việc', () => {
  const text = preparationText('Cuối tuần ở biển', [
    { id: 'one', label: 'Máy ảnh', done: true },
    { id: 'two', label: 'Khăn tắm', done: false },
  ]);
  assert.match(text, /Cuối tuần ở biển/);
  assert.match(text, /1\/2/);
  assert.match(text, /\[x\] Máy ảnh/);
  assert.match(text, /\[ \] Khăn tắm/);
});

test('bản lưu chuẩn bị tách theo kèo/thành viên và được xóa cùng dữ liệu cá nhân', () => {
  const mine = draftKey('trip', 'me', 'preparation-plan');
  const other = draftKey('trip', 'other', 'preparation-plan');
  const otherTrip = draftKey('other-trip', 'me', 'preparation-plan');
  const records = new Map([
    [mine, '{}'],
    [other, '{}'],
    [otherTrip, '{}'],
  ]);
  const storage = {
    get length() {
      return records.size;
    },
    key(index: number) {
      return [...records.keys()][index] ?? null;
    },
    removeItem(key: string) {
      records.delete(key);
    },
  } as Storage;
  clearFormDrafts(storage, draftKey('trip', 'me', ''));
  assert.equal(records.has(mine), false);
  assert.equal(records.has(other), true);
  assert.equal(records.has(otherTrip), true);
});
