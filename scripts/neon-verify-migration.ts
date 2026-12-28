// Read-only source/target comparison after migration. Never prints user records, hashes, or connection strings.
import pg from 'pg';
import { writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
const source = new pg.Client({
  connectionString: process.env.SUPABASE_DATABASE_URL,
  connectionTimeoutMillis: 15000,
});
const target = new pg.Client({
  connectionString: process.env.NEON_DATABASE_URL,
  connectionTimeoutMillis: 15000,
});
const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';
try {
  if (!process.env.SUPABASE_DATABASE_URL || !process.env.NEON_DATABASE_URL)
    throw Error('Missing migration environment');
  await source.connect();
  await target.connect();
  await source.query("begin isolation level repeatable read read only; set local timezone='UTC'");
  await target.query("begin isolation level repeatable read read only; set local timezone='UTC'");
  const names = (
    await source.query("select tablename from pg_tables where schemaname='public' order by tablename")
  ).rows.map((x) => x.tablename as string);
  const tables: Record<string, boolean> = {};
  for (const name of names) {
    const sql = `select count(*)::text as count, md5(coalesce(string_agg(h, '' order by h), '')) as checksum from (select md5(to_jsonb(t)::text) h from public.${quote(name)} t) q`;
    tables[name] = isDeepStrictEqual((await source.query(sql)).rows, (await target.query(sql)).rows);
  }
  const oldUsers = (
    await source.query(
      'select id::text,email,encrypted_password,email_confirmed_at,raw_user_meta_data,raw_app_meta_data from auth.users order by id',
    )
  ).rows;
  const newUsers = (
    await target.query(
      'select u.id,u.email,u."emailVerified",u."legacyMetadata",a.password from ck_auth_user u left join ck_auth_account a on a."userId"=u.id and a."providerId"=\'credential\' order by u.id',
    )
  ).rows;
  const result = {
    checkedAt: new Date().toISOString(),
    tables,
    sourceUserCount: oldUsers.length,
    targetUserCount: newUsers.length,
    idsPreserved: oldUsers.length === newUsers.length && oldUsers.every((u, i) => u.id === newUsers[i]?.id),
    emailsPreserved: oldUsers.every((u, i) => u.email.toLowerCase() === newUsers[i]?.email),
    passwordHashesPreserved: oldUsers.every(
      (u, i) => (u.encrypted_password || null) === (newUsers[i]?.password || null),
    ),
    verificationPreserved: oldUsers.every((u, i) => !!u.email_confirmed_at === newUsers[i]?.emailVerified),
    metadataPreserved: oldUsers.every((u, i) =>
      isDeepStrictEqual(
        { user: u.raw_user_meta_data, app: u.raw_app_meta_data },
        newUsers[i]?.legacyMetadata,
      ),
    ),
  };
  console.log(JSON.stringify(result));
  if (
    Object.values(tables).some((v) => !v) ||
    [
      result.idsPreserved,
      result.emailsPreserved,
      result.passwordHashesPreserved,
      result.verificationPreserved,
      result.metadataPreserved,
    ].some((v) => !v)
  )
    throw Error('Migration comparison mismatch');
  await writeFile('.private-backups/neon-account-integrity.json', JSON.stringify(result, null, 2), {
    mode: 0o600,
  });
  await source.query('rollback');
  await target.query('rollback');
} catch {
  console.error('Đối chiếu chưa đạt; chưa được chuyển cấu hình ứng dụng.');
  process.exitCode = 1;
} finally {
  await source.end().catch(() => {});
  await target.end().catch(() => {});
}
