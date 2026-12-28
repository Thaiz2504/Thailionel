import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);

test(
  'chuyển Neon: chặn sai đích/TLS/ghi chưa dừng và không in mật khẩu ngay từ trước kết nối',
  { timeout: 30000 },
  async () => {
    const password = 'private-password-never-log';
    const source = `postgresql://fixture:${password}@source.supabase.co/postgres`;
    const neon = `postgresql://fixture:${password}@ep-fixture.neon.tech/neondb?sslmode=require`;
    const cases = [
      { source: neon, target: neon, apply: false },
      { source, target: `postgresql://fixture:${password}@example.com/db`, apply: false },
      { source, target: neon.replace('sslmode=require', 'sslmode=disable'), apply: false },
      { source, target: password, apply: false },
      { source, target: neon, apply: true },
    ];
    await Promise.all(
      cases.map(async (c) => {
        let result: { stderr?: string; code?: unknown } | undefined;
        try {
          await exec(
            process.execPath,
            ['--experimental-strip-types', 'scripts/neon-migrate.ts', ...(c.apply ? ['--apply'] : [])],
            {
              env: {
                ...process.env,
                SUPABASE_DATABASE_URL: c.source,
                NEON_DATABASE_URL: c.target,
                MIGRATION_WRITES_PAUSED: 'no',
              },
              windowsHide: true,
            },
          );
        } catch (e) {
          result = e as typeof result;
        }
        assert.ok(result, 'Cấu hình không an toàn phải bị từ chối');
        assert.ok(!result.stderr?.includes(password), 'Thông báo lỗi không chứa mật khẩu');
      }),
    );
  },
);
