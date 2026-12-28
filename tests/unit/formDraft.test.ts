import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearFormDrafts,
  draftKey,
  draftRequestKey,
  DRAFT_TTL,
  parseFormDraft,
} from '../../src/lib/form-draft.ts';

const now = Date.parse('2026-12-09T10:00:00Z');
const draft = {
  version: 1,
  savedAt: now,
  fields: { description: 'Ăn tối', amountVnd: '150000', token: 'secret' },
  extra: { participants: ['a'] },
};

test('bản nháp chỉ nhận trường cho phép, giữ nội dung nháp chưa hợp lệ để người dùng sửa', () => {
  assert.deepEqual(parseFormDraft(JSON.stringify(draft), ['description', 'amountVnd'], now)?.fields, {
    description: 'Ăn tối',
    amountVnd: '150000',
  });
  assert.deepEqual(
    parseFormDraft(JSON.stringify({ ...draft, fields: { amountVnd: '' } }), ['amountVnd'], now)?.fields,
    { amountVnd: '' },
  );
});

test('bản nháp hỏng, quá 24 giờ, quá lớn, phiên bản lạ và thời gian tương lai bị bỏ', () => {
  for (const raw of [
    null,
    '{bad',
    'null',
    'x'.repeat(50001),
    JSON.stringify({ ...draft, version: 2 }),
    JSON.stringify({ ...draft, savedAt: now - DRAFT_TTL - 1 }),
    JSON.stringify({ ...draft, savedAt: now + 60001 }),
    JSON.stringify({ ...draft, fields: [] }),
    JSON.stringify({ ...draft, extra: [] }),
    JSON.stringify({ ...draft, fields: { description: 123 } }),
  ])
    assert.equal(parseFormDraft(raw, ['description'], now), null);
});

test('khóa nháp tách kèo, thành viên và biểu mẫu; xóa đúng phạm vi mà không ảnh hưởng ý tưởng đã lưu', () => {
  const mine = draftKey('trip', 'me', 'poll'),
    other = draftKey('trip', 'other', 'poll');
  assert.notEqual(mine, draftKey('another', 'me', 'poll'));
  assert.notEqual(mine, other);
  assert.notEqual(draftKey('a:b', 'c', 'poll'), draftKey('a', 'b:c', 'poll'));
  const values = new Map([
    [mine, '{}'],
    [other, '{}'],
    ['saved-ideas', '[]'],
  ]);
  const storage = {
    get length() {
      return values.size;
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
  } as Storage;
  clearFormDrafts(storage, draftKey('trip', 'me', ''));
  assert.equal(values.has(mine), false);
  assert.equal(values.has(other), true);
  clearFormDrafts(storage);
  assert.deepEqual([...values.keys()], ['saved-ideas']);
});

test('khóa chống gửi trùng của bản nháp ổn định sau tải lại, thay nội dung hoặc bản nháp mới thì khác', async () => {
  const body = { amountVnd: 150000, description: 'Ăn tối' };
  const key = await draftRequestKey('seed', body);
  assert.equal(key, await draftRequestKey('seed', structuredClone(body)));
  assert.notEqual(key, await draftRequestKey('seed', { ...body, amountVnd: 160000 }));
  assert.notEqual(key, await draftRequestKey('new-seed', body));
});
