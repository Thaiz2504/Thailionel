import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileProfileDraft } from '../../src/lib/profile-draft.ts';

const saved = { name: 'Minh Anh', image: null };
const incoming = { name: 'Hải Anh', image: '/images/escape-bay.jpg' };

test('hồ sơ: cập nhật trường chưa sửa từ dữ liệu máy chủ mới', () => {
  assert.deepEqual(reconcileProfileDraft(saved, saved, incoming), incoming);
});

test('hồ sơ: giữ tên đang nhập và nhận ảnh mới nếu ảnh chưa sửa', () => {
  const draft = { ...saved, name: 'Tên đang nhập ' };
  assert.deepEqual(reconcileProfileDraft(saved, draft, incoming), { ...incoming, name: draft.name });
  assert.equal(draft.name, 'Tên đang nhập ');
  assert.equal(saved.name, 'Minh Anh');
});

test('hồ sơ: giữ ảnh đã chọn hoặc đã xóa và cập nhật tên chưa sửa', () => {
  assert.deepEqual(reconcileProfileDraft(saved, { ...saved, image: '/images/escape-town.jpg' }, incoming), {
    ...incoming,
    image: '/images/escape-town.jpg',
  });
  assert.deepEqual(reconcileProfileDraft(incoming, { ...incoming, image: null }, saved), saved);
});

test('hồ sơ: sau khi lưu, giá trị đã lưu trở thành mốc đối chiếu cho lần cập nhật tiếp', () => {
  const submitted = { name: 'Tên đã lưu', image: '/images/escape-forest.jpg' };
  assert.deepEqual(reconcileProfileDraft(submitted, submitted, incoming), incoming);
  assert.deepEqual(reconcileProfileDraft(saved, submitted, incoming), submitted);
});
