import { PGlite } from '@electric-sql/pglite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changePlan, readPlan } from '../../src/server/application/itinerary.ts';
import type { Ctx } from '../../src/server/ctx.ts';
import type { Tx } from '../../src/server/db.ts';

test('Lịch trình chỉ cho chủ kèo sửa trong ngày đã chốt, tránh ghi đè bản mới', async () => {
  const db = new PGlite();
  try {
    const id = crypto.randomUUID();
    await db.exec(`
 create table trips(id uuid primary key,organizer_user_id text,status text,final_option_id int);
 create table members(id text,trip_id uuid,is_organizer boolean,removed_at timestamptz,anonymized_at timestamptz);
 create table poll_options(trip_id uuid,id int,start_date date,end_date date);
 create table audit_logs(trip_id uuid,actor_member_id text,action text,entity_type text,entity_id text,request_id text,meta jsonb);
 insert into trips values ('${id}','org','FINALIZED',1);
 insert into members values ('me','${id}',true,null,null);
 insert into poll_options values ('${id}',1,'2027-04-01','2027-04-02');`);
    await db.exec(readFileSync('supabase/migrations/0005_itinerary.sql', 'utf8'));
    const tx = {
      query: async (sql: string, values: unknown[]) => {
        const r = await db.query(sql, values);
        return { rows: r.rows, rowCount: r.rows.length || r.affectedRows };
      },
      release: () => {},
    } as unknown as Tx;
    const ctx = { pool: { connect: async () => tx }, now: () => new Date() } as unknown as Ctx;
    const write = (input: object, userId = 'org') => changePlan(ctx, id, { userId }, input);
    const item = { action: 'add', title: 'Đi biển', time: '09:00', day: '2027-04-01', place: 'Đà Nẵng' };
    await assert.rejects(write(item, 'stranger'), { code: 'ERR_NOT_FOUND' });
    await assert.rejects(write({ ...item, day: '2027-04-03' }), { code: 'ERR_VALIDATION' });
    await write(item);
    await write({ ...item, time: '07:00' });
    const rows = await readPlan(tx, id);
    assert.deepEqual(
      rows.map((r) => r.time),
      ['07:00', '09:00'],
    );
    const edit = { ...rows[0], action: 'edit', day: '2027-04-02' };
    await write(edit);
    await assert.rejects(write(edit), { code: 'ERR_VERSION' });
    const updated = (await readPlan(tx, id))[1]!;
    assert.equal(updated.day, '2027-04-02');
    await write({ id: updated.id, version: updated.version, action: 'remove' });
    assert.equal((await readPlan(tx, id)).length, 1);
    await db.exec("update trips set status='CLOSED'");
    await assert.rejects(write(item), { code: 'ERR_STATE' });
  } finally {
    await db.close();
  }
});
