// Runs with Node 22+. Credentials stay in environment variables, never shell arguments or output.
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const apply = process.argv.includes('--apply');
const resumePublic = process.argv.includes('--resume-public');
let phase = 'preflight';
const required = (key: string) => {
  const v = process.env[key];
  if (!v) throw Error('Thiếu ' + key);
  return v;
};
const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';
const parseURL = (key: string) => {
  try {
    return new URL(required(key));
  } catch {
    throw Error('Thiếu hoặc sai chuỗi kết nối ' + key + '. Không in chuỗi kết nối ra màn hình.');
  }
};
const sourceUrl = parseURL('SUPABASE_DATABASE_URL');
const targetUrl = parseURL('NEON_DATABASE_URL');
if (
  !['postgres:', 'postgresql:'].includes(sourceUrl.protocol) ||
  !['postgres:', 'postgresql:'].includes(targetUrl.protocol)
)
  throw Error('Chuỗi kết nối phải là PostgreSQL.');
if (
  sourceUrl.hostname === targetUrl.hostname &&
  (sourceUrl.port || '5432') === (targetUrl.port || '5432') &&
  sourceUrl.pathname === targetUrl.pathname
)
  throw Error('Nguồn và đích phải khác nhau.');
if (!/\.neon\.(tech|build)$/.test(targetUrl.hostname))
  throw Error('Đích phải là Neon; không ghi vào một máy chủ chưa xác định.');
if (!['require', 'verify-full'].includes(targetUrl.searchParams.get('sslmode') || 'require'))
  throw Error('Kết nối Neon phải dùng TLS.');
if (!targetUrl.searchParams.has('sslmode')) targetUrl.searchParams.set('sslmode', 'require');
if (apply && process.env.MIGRATION_WRITES_PAUSED !== 'yes')
  throw Error('Hãy tạm dừng ghi trên web nguồn rồi đặt MIGRATION_WRITES_PAUSED=yes trước khi --apply.');
const source = new pg.Client({ connectionString: sourceUrl.href, connectionTimeoutMillis: 15000 });
const target = new pg.Client({ connectionString: targetUrl.href, connectionTimeoutMillis: 15000 });

function childEnv(url: URL) {
  return {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGSSLMODE: url.searchParams.get('sslmode') || 'require',
    PGCONNECT_TIMEOUT: '15',
  };
}
async function tool(name: string, args: string[], url: URL): Promise<string> {
  const exe = process.platform === 'win32' ? name + '.exe' : name;
  try {
    return (
      await run(process.env.PG_BIN ? join(process.env.PG_BIN, exe) : exe, args, {
        env: childEnv(url),
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
      })
    ).stdout;
  } catch {
    throw Error(
      name +
        ' thất bại. Kiểm tra phiên bản PostgreSQL client, kết nối và quyền truy cập; không đưa mật khẩu vào dòng lệnh.',
    );
  }
}
const tables = async (db: pg.Client) =>
  (
    await db.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname='public' order by tablename",
    )
  ).rows.map((x) => x.tablename);
async function fingerprint(db: pg.Client, table: string, schema = 'public') {
  const row = (
    await db.query(
      `select count(*)::text as count, md5(coalesce(string_agg(h, '' order by h), '')) as checksum from (select md5(to_jsonb(t)::text) as h from ${quote(schema)}.${quote(table)} t) q`,
    )
  ).rows[0];
  return row as { count: string; checksum: string };
}

try {
  await source.connect();
  await target.connect();
  await source.query("begin isolation level repeatable read read only; set local timezone='UTC'");
  await target.query("set timezone='UTC'");
  const names = await tables(source);
  if (!['trips', 'members', 'expenses', 'member_sessions'].every((t) => names.includes(t)))
    throw Error('Nguồn không có đủ bảng của Chốt Kèo.');
  const targetTables = await tables(target);
  if (resumePublic) {
    if (!apply || JSON.stringify(targetTables) !== JSON.stringify(names))
      throw Error('Chỉ tiếp tục khi đích có đúng các bảng public nguồn và chưa có bảng auth mới.');
  } else if (targetTables.length)
    throw Error('Đích phải trống. Chọn database/branch Neon mới; không ghi đè dữ liệu đang có.');
  if (names.some((t) => t.startsWith('ck_auth_')))
    throw Error('Nguồn đã có bảng Better Auth. Cần đối chiếu riêng trước khi tiếp tục.');
  const users = (
    await source.query(
      'select id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_user_meta_data, raw_app_meta_data, phone, banned_until, is_anonymous from auth.users order by id',
    )
  ).rows;
  const authFingerprint = await fingerprint(source, 'users', 'auth');
  if (
    users.some(
      (u) =>
        !u.email ||
        u.phone ||
        u.is_anonymous ||
        (u.banned_until && new Date(u.banned_until) > new Date()) ||
        (u.raw_app_meta_data?.providers ?? []).some((p: string) => p !== 'email') ||
        (u.encrypted_password && !/^\$2[aby]\$/.test(u.encrypted_password)),
    )
  )
    throw Error(
      'Có tài khoản không thuộc email/OTP/bcrypt hoặc đang bị khóa. Dừng để tránh mất quyền truy cập.',
    );
  if (new Set(users.map((u) => u.email.toLowerCase())).size !== users.length)
    throw Error('Email trùng sau chuẩn hóa; không tự gộp tài khoản.');
  const uid = new Set(users.map((u) => u.id));
  const owners = (
    await source.query(
      'select organizer_user_id id from trips where organizer_user_id is not null union select user_id id from members where user_id is not null',
    )
  ).rows;
  if (owners.some((u) => !uid.has(u.id)))
    throw Error('Có mã tài khoản trong kèo không tồn tại ở nguồn xác thực.');
  if (
    (await source.query("select to_regclass('auth.mfa_factors') as t")).rows[0].t &&
    Number(
      (await source.query("select count(*) from auth.mfa_factors where status='verified'")).rows[0].count,
    )
  )
    throw Error('Có MFA đang dùng; cần kế hoạch chuyển MFA riêng.');
  if (
    (await source.query("select to_regclass('storage.objects') as t")).rows[0].t &&
    Number((await source.query('select count(*) from storage.objects')).rows[0].count)
  )
    throw Error('Có tệp trong Supabase Storage; cần sao lưu và chuyển tệp trước.');
  const expected: Record<string, { count: string; checksum: string }> = {};
  for (const name of names) expected[name] = await fingerprint(source, name);
  if (resumePublic)
    for (const name of names)
      if (JSON.stringify(await fingerprint(target, name)) !== JSON.stringify(expected[name]))
        throw Error('Không tiếp tục vì dữ liệu public đích khác nguồn: ' + name);
  console.log(
    JSON.stringify({
      mode: apply ? 'apply' : 'dry-run',
      tables: expected,
      users: users.length,
      sourceWritten: false,
    }),
  );
  if (!apply) {
    console.log('Chỉ kiểm tra; chưa tạo bản sao, chưa chuyển dữ liệu hoặc thay cấu hình.');
  } else {
    const folder = join(root, '.private-backups', new Date().toISOString().replaceAll(':', '-'));
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const snapshot = (await source.query('select pg_export_snapshot() id')).rows[0].id;
    phase = 'backup';
    const archive = join(folder, 'public.dump');
    await tool(
      'pg_dump',
      [
        '--format=custom',
        '--schema=public',
        '--no-owner',
        '--no-acl',
        '--snapshot=' + snapshot,
        '--file=' + archive,
      ],
      sourceUrl,
    );
    // Independent source-auth backup for rollback; never restored into Neon's platform auth.
    await tool(
      'pg_dump',
      [
        '--format=custom',
        '--schema=auth',
        '--no-owner',
        '--no-acl',
        '--snapshot=' + snapshot,
        '--file=' + join(folder, 'source-auth.dump'),
      ],
      sourceUrl,
    );
    const list = await tool('pg_restore', ['--list', archive], targetUrl);
    const listFile = join(folder, 'restore.list');
    await writeFile(
      listFile,
      list
        .split('\n')
        .map((line) => (/ SCHEMA - public /.test(line) ? ';' + line : line))
        .join('\n'),
      { mode: 0o600 },
    );
    phase = 'restore-public';
    if (!resumePublic)
      await tool(
        'pg_restore',
        [
          '--single-transaction',
          '--no-owner',
          '--no-acl',
          '--use-list=' + listFile,
          '--dbname=' + decodeURIComponent(targetUrl.pathname.slice(1)),
          archive,
        ],
        targetUrl,
      );
    await target.query('begin');
    try {
      phase = 'auth-schema';
      await target.query(await readFile(join(root, 'supabase/migrations/0004_neon_auth.sql'), 'utf8'));
      phase = 'auth-users';
      for (const u of users) {
        await target.query(
          'insert into ck_auth_user(id,name,email,"emailVerified",image,"legacyMetadata","createdAt","updatedAt") values($1,$2,$3,$4,$5,$6,$7,$8)',
          [
            u.id,
            u.raw_user_meta_data?.full_name || u.raw_user_meta_data?.name || u.email.split('@')[0],
            u.email.toLowerCase(),
            !!u.email_confirmed_at,
            u.raw_user_meta_data?.avatar_url || null,
            { user: u.raw_user_meta_data, app: u.raw_app_meta_data },
            u.created_at,
            u.updated_at || u.created_at,
          ],
        );
        if (u.encrypted_password)
          await target.query(
            'insert into ck_auth_account(id,"accountId","providerId","userId",password,"createdAt","updatedAt") values($1,$2,$3,$2,$4,$5,$6)',
            [
              randomUUID(),
              u.id,
              'credential',
              u.encrypted_password,
              u.created_at,
              u.updated_at || u.created_at,
            ],
          );
      }
      phase = 'verify-target';
      for (const name of names)
        if (JSON.stringify(await fingerprint(target, name)) !== JSON.stringify(expected[name]))
          throw Error('Đối chiếu dữ liệu không khớp: ' + name);
      if (Number((await target.query('select count(*) from ck_auth_user')).rows[0].count) !== users.length)
        throw Error('Số tài khoản không khớp.');
      await target.query('commit');
    } catch (e) {
      await target.query('rollback');
      throw e;
    }
    // Leave the export snapshot and verify a fresh source snapshot: detect unexpected writes during the transfer.
    phase = 'verify-fresh-source';
    await source.query("rollback; begin isolation level repeatable read read only; set local timezone='UTC'");
    if (JSON.stringify(await tables(source)) !== JSON.stringify(names))
      throw Error('Lược đồ nguồn đã thay đổi; chưa được cutover.');
    for (const name of names)
      if (JSON.stringify(await fingerprint(source, name)) !== JSON.stringify(expected[name]))
        throw Error(
          'Nguồn vẫn phát sinh ghi khi chuyển: ' +
            name +
            '. Giữ web ở nguồn và dừng mọi đường ghi trước khi thử lại.',
        );
    if (JSON.stringify(await fingerprint(source, 'users', 'auth')) !== JSON.stringify(authFingerprint))
      throw Error('Tài khoản nguồn đã thay đổi trong lúc chuyển; chưa được cutover.');
    await writeFile(
      join(folder, 'verified.json'),
      JSON.stringify(
        {
          tables: expected,
          users: users.length,
          sourceUnchanged: true,
          verifiedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    console.log(
      'Đã sao chép và đối chiếu. Supabase và .env.local không bị thay đổi. Thử đăng nhập trên bản staging trước khi đổi cấu hình triển khai.',
    );
  }
  await source.query('rollback');
} catch (e) {
  const dbError = e as { code?: string; table?: string; column?: string; constraint?: string };
  console.error(
    JSON.stringify({
      phase,
      code: /^[A-Z0-9_]+$/.test(dbError?.code ?? '') ? dbError.code : undefined,
      table: dbError?.table,
      column: dbError?.column,
      constraint: dbError?.constraint,
    }),
  );
  // pg errors can contain user values/credentials; only print messages created by this script.
  if (e instanceof Error && e.constructor === Error) console.error(e.message);
  else
    console.error(
      'Chuyển dữ liệu chưa hoàn tất. Nguồn được giữ nguyên; kiểm tra kết nối và quyền trước khi thử lại.',
    );
  process.exitCode = 1;
} finally {
  await source.end().catch(() => {});
  await target.end().catch(() => {});
}
