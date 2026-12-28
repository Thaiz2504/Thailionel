import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('Báo cáo vận hành tính p95, báo lỗi 5xx, bỏ dữ liệu ngoài danh sách cho phép', () => {
  const sample = Array.from({ length: 100 }, (_, i) =>
    JSON.stringify({
      route: 'GET /api/health',
      status: i < 5 ? 503 : 200,
      durationMs: i + 1,
      requestId: 'private-marker',
    }),
  );
  const run = (lines: string[]) =>
    spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/ops-report.ts'], {
      input: lines.join('\n'),
      encoding: 'utf8',
    });
  const result = run([
    ...sample,
    'broken',
    JSON.stringify({ route: 'GET /private-marker', status: 200, durationMs: 1 }),
  ]);
  assert.equal(result.status, 2);
  assert.ok(!result.stdout.includes('private-marker'));
  const report = JSON.parse(result.stdout);
  assert.equal(report.skipped, 2);
  assert.equal(report.routes[0].p95Ms, 95);
  assert.equal(report.routes[0].errors, 5);
  assert.equal(run(sample.slice(5)).status, 0);
  assert.equal(run([]).status, 1);
});
