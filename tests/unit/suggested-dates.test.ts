import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { suggestedDatesSql } from '../../src/server/repositories/suggested-dates.ts';

test('Gợi ý lịch chỉ tính người rảnh liên tục, đúng kèo và còn hoạt động', { timeout: 90000 }, async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create table members(id int primary key, trip_id int, removed_at date, anonymized_at date);
      create table availability(member_id int, day date, primary key(member_id,day));
      insert into members values (1,1,null,null),(2,1,null,null),(3,1,null,null),
        (4,1,now(),null),(5,1,null,now()),(6,2,null,null);
      insert into availability select m, date '2028-02-27' + i
        from generate_series(4,6) m cross join generate_series(0,12) i;
      insert into availability values
        (1,'2028-02-28'),(1,'2028-03-01'),(2,'2028-02-28'),(2,'2028-02-29'),
        (3,'2028-02-29'),(3,'2028-03-01');
    `);
    const read = async (now: string) =>
      (
        await db.query<{ start: string; end: string; duration: number; count: number }>(suggestedDatesSql, [
          1,
          '2028-02-27',
          '2028-03-09',
          now,
        ])
      ).rows;
    const rows = await read('2028-02-27T00:00:00Z');
    assert.deepEqual(
      rows.filter((r) => r.duration === 2),
      [
        { start: '2028-02-28', end: '2028-02-29', duration: 2, count: 1 },
        { start: '2028-02-29', end: '2028-03-01', duration: 2, count: 1 },
      ],
    );
    assert.ok(!rows.some((r) => r.duration >= 3));
    await db.exec("insert into availability select 3, date '2028-03-01' + i from generate_series(1,10) i");
    const after = await read('2028-02-29T17:00:00Z');
    assert.ok(after.every((r) => r.start >= '2028-03-01' && r.end <= '2028-03-09' && r.duration <= 7));
    assert.deepEqual(
      after.filter((r) => r.duration === 7).map((r) => r.start),
      ['2028-03-01', '2028-03-02', '2028-03-03'],
    );
    assert.equal(after.filter((r) => r.duration === 1).length, 3);
    assert.deepEqual(await read('2028-03-10T00:00:00Z'), []);
  } finally {
    await db.close();
  }
});
