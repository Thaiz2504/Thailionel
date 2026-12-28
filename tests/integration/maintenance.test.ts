import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { pool, uuid, newTrip, join, orgMemberId } from './helpers.ts';

after(() => pool.end());

const NOW = '2026-12-05T00:00:00Z';
const ago = (days: number): string => new Date(new Date(NOW).getTime() - days * 86_400_000).toISOString();
const purge = async (): Promise<Record<string, number>> =>
  Object.fromEntries(
    (await pool.query('select * from purge_expired($1)', [NOW])).rows.map((r) => [
      r.table_name,
      Number(r.rows_deleted),
    ]),
  );
const count = async (sql: string, args: unknown[] = []): Promise<number> =>
  (await pool.query(sql, args)).rows[0].n;

test('purge_expired dọn dữ liệu hết hạn quá 7 ngày, giữ dữ liệu còn hạn hoặc mới hết hạn, không đụng audit_logs và dữ liệu nghiệp vụ', async () => {
  const t = await newTrip('Dọn dẹp');
  const m = await join(t.token, 'Bình');
  const org = await orgMemberId(t.tripId);
  const tag = uuid();

  // idempotency_keys: hết hạn 8 ngày (xóa), hết hạn 1 ngày (giữ), còn hạn (giữ)
  for (const [k, days] of [
    ['old', 8],
    ['recent', 1],
    ['live', -1],
  ] as const)
    await pool.query(
      `insert into idempotency_keys (scope, key, request_hash, expires_at) values ($1, $2, 'h', $3)`,
      ['t:' + tag, k, ago(days)],
    );
  // rate_limits: 2 ngày (xóa), vài giờ (giữ)
  await pool.query(
    `insert into rate_limits (bucket_hash, window_start, hits) values ($1, $2, 1), ($1, $3, 1)`,
    ['b' + tag, ago(2), ago(0.1)],
  );
  // member_sessions: hết hạn 8 ngày (xóa), thu hồi 8 ngày trước (xóa), thu hồi 1 ngày trước (giữ), còn hạn (giữ)
  const sess = async (name: string, exp: string, rev: string | null) =>
    pool.query(
      `insert into member_sessions (member_id, token_hash, expires_at, revoked_at) values ($1, $2, $3, $4)`,
      [m.memberId, name + tag, exp, rev],
    );
  await sess('s_exp_old', ago(8), null);
  await sess('s_rev_old', ago(-30), ago(8));
  await sess('s_rev_new', ago(-30), ago(1));
  await sess('s_live', ago(-30), null);
  // recovery_links: hết hạn 8 ngày (xóa), dùng 8 ngày trước (xóa), còn sống (giữ). BR-07: chỉ một link sống mỗi thành viên nên dùng ba thành viên khác nhau.
  const m2 = await join(t.token, 'Cúc'),
    m3 = await join(t.token, 'Dũng');
  const link = async (mid: string, name: string, exp: string, used: string | null) =>
    pool.query(
      `insert into recovery_links (member_id, token_hash, created_by_member_id, expires_at, used_at) values ($1, $2, $3, $4, $5)`,
      [mid, name + tag, org, exp, used],
    );
  await link(m.memberId, 'l_exp_old', ago(8), null);
  await link(m2.memberId, 'l_used_old', ago(-1), ago(8));
  await link(m3.memberId, 'l_live', ago(-1), null);

  const auditBefore = await count('select count(*)::int n from audit_logs');
  const membersBefore = await count('select count(*)::int n from members where trip_id = $1', [t.tripId]);
  const r = await purge();
  assert.ok(
    r.idempotency_keys! >= 1 && r.rate_limits! >= 1 && r.member_sessions! >= 2 && r.recovery_links! >= 2,
    JSON.stringify(r),
  );

  const keys = (
    await pool.query('select key from idempotency_keys where scope = $1 order by key', ['t:' + tag])
  ).rows.map((x) => x.key);
  assert.deepEqual(keys, ['live', 'recent']);
  assert.equal(await count('select count(*)::int n from rate_limits where bucket_hash = $1', ['b' + tag]), 1);
  const sessions = (
    await pool.query(
      `select token_hash from member_sessions where token_hash like '%' || $1 order by token_hash`,
      [tag],
    )
  ).rows.map((x) => x.token_hash.replace(tag, ''));
  assert.deepEqual(sessions, ['s_live', 's_rev_new']);
  const links = (
    await pool.query(`select token_hash from recovery_links where token_hash like '%' || $1`, [tag])
  ).rows.map((x) => x.token_hash.replace(tag, ''));
  assert.deepEqual(links, ['l_live']);

  // Không đụng audit_logs và dữ liệu nghiệp vụ
  assert.ok(auditBefore > 0);
  assert.equal(
    await count('select count(*)::int n from audit_logs'),
    auditBefore,
    'audit_logs không bị đụng',
  );
  assert.equal(
    await count('select count(*)::int n from members where trip_id = $1', [t.tripId]),
    membersBefore,
    'thành viên không bị đụng',
  );
});

test('purge_expired chạy lặp lại an toàn: lần hai không xóa thêm gì từ chính các dòng đã dọn', async () => {
  await purge();
  const again = await purge();
  assert.equal(
    again.idempotency_keys! + again.member_sessions! + again.recovery_links!,
    0,
    JSON.stringify(again),
  );
});

test('hàm dọn không gọi được bởi vai trò công khai (revoke from public)', async () => {
  const r = await pool.query(
    `select has_function_privilege('public', 'purge_expired(timestamptz)', 'execute') as ok`,
  );
  assert.equal(r.rows[0].ok, false);
});
