import pg from 'pg';
import { readFile } from 'node:fs/promises';

if (!process.env.DATABASE_URL) throw new Error('Thiếu DATABASE_URL');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 12000 });
try {
  const files = process.argv.includes('--finance') ? ['0006_trip_finance.sql'] : ['0005_itinerary.sql'];
  await client.connect();
  await client.query('begin');
  await client.query("set local lock_timeout='4s'");
  for (const file of files)
    await client.query(await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'));
  if (process.argv.includes('--finance')) {
    await client.query('select spending_limit_vnd from trips limit 0');
    await client.query('select member_id,bank,holder,account_number from member_payouts limit 0');
    await client.query('select expense_id,uploaded_by,jpeg from expense_receipts limit 0');
  } else
    await client.query('select trip_id,id,day,starts_at,title,place,version from trip_activities limit 0');
  await client.query('commit');
  console.log('Đã kiểm tra cấu trúc dữ liệu', files);
} catch (e) {
  console.error('Không cập nhật được cấu trúc dữ liệu', e.code);
  process.exitCode = 1;
} finally {
  await client.end();
}
