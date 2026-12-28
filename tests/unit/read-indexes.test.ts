import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

test('PostgreSQL dùng chỉ mục theo chủ kèo và hoạt động gần nhất', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create table trips (organizer_user_id uuid, created_at timestamptz);
      create table audit_logs (trip_id uuid, created_at timestamptz, id bigint);
      insert into trips select md5((i%1000)::text)::uuid, now() from generate_series(1,20000) i;
      insert into audit_logs select organizer_user_id, created_at, row_number() over () from trips;
      analyze trips;
      analyze audit_logs;`);
    await db.exec(readFileSync('supabase/migrations/0007_read_indexes.sql', 'utf8'));
    for (const [query, index] of [
      [
        "select * from trips where organizer_user_id=md5('1')::uuid order by created_at desc",
        'trips_organizer_created',
      ],
      [
        "select * from audit_logs where trip_id=md5('1')::uuid order by created_at desc,id desc limit 30",
        'audit_trip_recent',
      ],
    ] as const) {
      const plan = await db.query('explain (analyze, format json) ' + query);
      assert.ok(JSON.stringify(plan.rows).includes(index), index);
    }
  } finally {
    await db.close();
  }
});
