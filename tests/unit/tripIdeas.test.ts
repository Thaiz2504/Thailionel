import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultIdeaFilters,
  filterTripIdeas,
  findTripIdea,
  ideaTripUrl,
  parseSavedIdeas,
  toggleComparedIdea,
  tripIdeas,
} from '../../src/lib/trip-ideas.ts';
import { safeNextPath } from '../../src/server/auth/safeNext.ts';

test('khám phá: mặc định đủ ý tưởng, lọc gu + số ngày + dự trù cùng lúc', () => {
  assert.deepEqual(filterTripIdeas(defaultIdeaFilters), tripIdeas);
  assert.deepEqual(
    filterTripIdeas({ vibe: 'nature', days: '2', budget: '1000000' }).map((idea) => idea.id),
    ['forest-reset'],
  );
  assert.equal(filterTripIdeas({ vibe: 'coast', days: 'all', budget: '1000000' }).length, 0);
});

test('dự trù chấp nhận đúng mức giới hạn và không bỏ qua thời gian đã chọn', () => {
  const results = filterTripIdeas({ vibe: 'all', days: '3', budget: '2000000' });
  assert.deepEqual(
    results.map((idea) => idea.id),
    ['bay-slow'],
  );
  assert.ok(results.every((idea) => idea.budget <= 2000000 && idea.days === 3));
});

test('tìm cảm hứng bằng tiếng Việt có hoặc không dấu, nhiều từ và hoạt động', () => {
  for (const query of ['BÌNH MINH', '  binh   minh  ', 'bình minh']) {
    assert.deepEqual(
      filterTripIdeas({ ...defaultIdeaFilters, query }).map((idea) => idea.id),
      ['coast-weekend'],
    );
  }
  assert.deepEqual(
    filterTripIdeas({ ...defaultIdeaFilters, query: 'dong co' }).map((idea) => idea.id),
    ['forest-reset', 'nature-day'],
  );
  assert.deepEqual(filterTripIdeas({ ...defaultIdeaFilters, query: 'picnic', vibe: 'coast' }), []);
  assert.deepEqual(filterTripIdeas({ ...defaultIdeaFilters, query: '   ' }), tripIdeas);
  assert.deepEqual(filterTripIdeas({ ...defaultIdeaFilters, query: '<script>' }), []);
});

test('sắp xếp sau khi lọc, giữ thứ tự dữ liệu gốc và ưu tiên dự trù khi cùng số ngày', () => {
  const original = tripIdeas.map((idea) => idea.id);
  const byBudget = filterTripIdeas({ ...defaultIdeaFilters, vibe: 'coast', sort: 'budget' });
  assert.deepEqual(
    byBudget.map((idea) => idea.id),
    ['coast-weekend', 'bay-slow'],
  );
  const byDays = filterTripIdeas({ ...defaultIdeaFilters, sort: 'days' });
  assert.deepEqual(
    byDays.map((idea) => idea.id),
    ['nature-day', 'discovery-day', 'forest-reset', 'coast-weekend', 'bay-slow', 'discovery-long'],
  );
  assert.deepEqual(
    tripIdeas.map((idea) => idea.id),
    original,
  );
});

test('dữ liệu ý tưởng đã lưu bị hỏng hoặc sai dạng không làm hỏng trang', () => {
  for (const raw of [null, '', '{broken', 'null', '{}', '"coast-weekend"', '42'])
    assert.deepEqual(parseSavedIdeas(raw), []);
});

test('chỉ giữ ID ý tưởng có thật, gỡ trùng và bỏ giá trị không phải chuỗi', () => {
  assert.deepEqual(
    parseSavedIdeas(JSON.stringify(['forest-reset', 1, null, {}, 'invalid', 'forest-reset', 'bay-slow'])),
    ['forest-reset', 'bay-slow'],
  );
});

test('đầu vào URL không xác định hoặc lặp lại không được điền vào form tạo kèo', () => {
  for (const id of [undefined, null, ['coast-weekend'], 'invalid', '<script>', '__proto__'])
    assert.equal(findTripIdea(id), undefined);
  assert.equal(findTripIdea('coast-weekend')?.title, tripIdeas[0]!.title);
  assert.equal(new Set(tripIdeas.map((idea) => idea.id)).size, tripIdeas.length);
  assert.ok(tripIdeas.every((idea) => idea.title.length <= 80));
});

test('ý tưởng và neo tạo kèo được giữ qua đường dẫn đăng nhập an toàn', () => {
  const target = ideaTripUrl('forest-reset');
  assert.equal(target, '/trips?idea=forest-reset#create-trip');
  assert.equal(safeNextPath(target, '/trips'), target);
});

test('so sánh giới hạn ba ý tưởng nhưng vẫn bỏ chọn và thêm lại được', () => {
  const current = ['coast-weekend', 'forest-reset', 'bay-slow'];
  assert.deepEqual(toggleComparedIdea(current, 'nature-day'), current);
  const removed = toggleComparedIdea(current, 'forest-reset');
  assert.deepEqual(removed, ['coast-weekend', 'bay-slow']);
  assert.deepEqual(toggleComparedIdea(removed, 'nature-day'), ['coast-weekend', 'bay-slow', 'nature-day']);
  assert.deepEqual(current, ['coast-weekend', 'forest-reset', 'bay-slow']);
});

test('so sánh bỏ ID lạ và trùng trước khi tính giới hạn', () => {
  assert.deepEqual(toggleComparedIdea(['invalid', 'forest-reset', 'forest-reset'], 'coast-weekend'), [
    'forest-reset',
    'coast-weekend',
  ]);
  assert.deepEqual(toggleComparedIdea(['forest-reset'], '__proto__'), ['forest-reset']);
  assert.deepEqual(toggleComparedIdea([], 'invalid'), []);
});
