// Only for the separately provisioned, initially empty migration-validation branch.
import pg from 'pg';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { neonAuthService, type AuthMail } from '../src/server/auth/neon.ts';

const url = new URL(process.env.DATABASE_URL || '');
if (
  !process.env.NEON_VALIDATION_BRANCH_ID ||
  url.hostname !== process.env.NEON_VALIDATION_HOST ||
  url.hostname === process.env.NEON_PRODUCTION_HOST ||
  !url.hostname.endsWith('.neon.tech')
)
  throw Error('Chỉ chạy trên branch kiểm thử Neon riêng đã được ràng buộc.');
const pool = new pg.Pool({ connectionString: url.href, max: 5, connectionTimeoutMillis: 15000 });
try {
  const tables = (await pool.query("select tablename from pg_tables where schemaname='public'")).rows;
  if (tables.length) throw Error('Branch kiểm thử phải trống; không xóa hoặc ghi đè dữ liệu đã có.');
  const client = await pool.connect();
  try {
    await client.query('begin');
    for (const name of (await readdir('supabase/migrations')).filter((x) => x.endsWith('.sql')).sort())
      await client.query(await readFile(resolve('supabase/migrations', name), 'utf8'));
    await client.query('commit');
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    client.release();
  }
  const mails: AuthMail[] = [];
  const service = neonAuthService({
    pool,
    origin: 'http://localhost:3000',
    secret: randomUUID() + randomUUID(),
    sendMail: async (m) => {
      mails.push(m);
    },
  });
  const email = 'cloud-fixture-' + randomUUID() + '@example.invalid';
  const password = 'Cloud-fixture-password-123!';
  assert.equal(await service.signUpPassword!(email, password, 'http://localhost:3000/trips'), null);
  const otp = mails.findLast((m) => m.to === email)?.text.match(/\b\d{6}\b/)?.[0];
  assert.ok(otp);
  const session = await service.verifyEmailCode(email, otp!);
  assert.ok(session);
  assert.equal((await service.signInPassword!(email, password))?.userId, session!.userId);
  assert.equal((await service.getUser(session!.accessToken))?.userId, session!.userId);
  await service.signOut(session!.accessToken);
  assert.equal(await service.getUser(session!.accessToken), null);
  console.log('PASS: schema và đăng ký/OTP/mật khẩu/phiên/đăng xuất trên Neon thật; email giữ trong bộ nhớ.');
  await pool.end();
  const env = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGSSLMODE: 'require',
    PGCONNECT_TIMEOUT: '15',
  };
  const tests = (await readdir('tests/integration'))
    .filter((x) => x.endsWith('.test.ts'))
    .sort()
    .map((x) => resolve('tests/integration', x));
  const child = spawn(
    process.execPath,
    ['--experimental-strip-types', '--test', '--test-concurrency=1', '--test-timeout=120000', ...tests],
    { env, windowsHide: true, stdio: 'inherit' },
  );
  const code = await new Promise<number>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (c) => resolve(c ?? 1));
  });
  if (code)
    throw Error(
      'Có kiểm thử tích hợp chưa đạt; chỉ branch thử chứa dữ liệu fixture, chưa chạm production hoặc Supabase.',
    );
} catch {
  console.error(
    'Kiểm thử Neon chưa hoàn tất. Không sửa dữ liệu nguồn/production; kiểm tra quyền kết nối và nhật ký kiểm thử riêng.',
  );
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
}
