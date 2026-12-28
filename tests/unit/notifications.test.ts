import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { tripUpdates } from '../../src/server/repositories/audit.ts';
import type { Tx } from '../../src/server/db.ts';

test('Thông báo tách từng kèo, thành viên, quyền xem phiếu và không lặp khi kết nối lại', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
 create table members(id text,trip_id text,is_organizer boolean,created_at timestamptz default '2026-01-01',removed_at timestamptz,anonymized_at timestamptz);
 create table audit_logs(id bigserial,trip_id text,actor_member_id text,action text,created_at timestamptz default '2026-02-01');
 insert into members(id,trip_id,is_organizer) values ('a','one',true),('b','one',false),('c','two',false);
 insert into audit_logs(trip_id,actor_member_id,action) values
 ('one','a','POLL_OPENED'),('one','b','MEMBER_JOINED'),('one','b','BALLOT_SUBMITTED'),
 ('one','a','RECOVERY_LINK_CREATED'),('two','c','EXPENSE_DELETED'),('one','d','EXPENSE_CREATED');
 insert into audit_logs(trip_id,action,created_at) values ('one','TRIP_CANCELLED','2025-01-01');
 `);
    const load = (id: string) => tripUpdates(db as unknown as Tx, 'one', id);
    const guest = await load('b');
    assert.deepEqual(
      guest.map((n) => n.action),
      ['EXPENSE_CREATED', 'POLL_OPENED'],
    );
    assert.deepEqual(Object.keys(guest[0]!), ['id', 'action', 'createdAt']);
    assert.deepEqual(await load('b'), guest);
    assert.deepEqual(
      (await load('a')).map((n) => n.action),
      ['EXPENSE_CREATED', 'BALLOT_SUBMITTED', 'MEMBER_JOINED'],
    );
    assert.deepEqual(await load('c'), []);
    await db.exec("update members set removed_at=now() where id='b'");
    assert.deepEqual(await load('b'), []);
  } finally {
    await db.close();
  }
});
