import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderApiDoc } from '../../scripts/apiDoc.ts';

test('docs/API.md khớp bảng route trong code (chạy npm run docs:api nếu đỏ)', () => {
  assert.equal(readFileSync(new URL('../../docs/API.md', import.meta.url), 'utf8'), renderApiDoc());
});
