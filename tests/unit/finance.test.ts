import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { PGlite } from '@electric-sql/pglite';
import { spending } from '../../src/lib/spending.ts';
import { getBalances } from '../../src/server/application/uc13-balances.ts';
import { getExpenses, saveReceipt } from '../../src/server/application/uc12-expenses.ts';
import { saveBudget, savePayout, eraseFinance, getReceipt } from '../../src/server/application/finance.ts';
import { createSession } from '../../src/server/repositories/sessions.ts';
import type { Tx } from '../../src/server/db.ts';
import type { Ctx } from '../../src/server/ctx.ts';

test('Biểu đồ đối chiếu tổng theo ngày và người trả, cảnh báo đúng mốc', () => {
  const items = [
    { spentOn: '2027-01-01', amountVnd: 50, payerId: 'a' },
    { spentOn: '2027-01-01', amountVnd: 30, payerId: 'b' },
  ];
  assert.deepEqual(spending(items, 100, 'spentOn').rows, [['2027-01-01', 80]]);
  assert.deepEqual(spending(items, 100, 'payerId').rows, [
    ['a', 50],
    ['b', 30],
  ]);
  assert.deepEqual(
    [null, 200, 100, 80, 60].map((n) => spending(items, n, 'spentOn').state),
    ['unset', 'within', 'near', 'full', 'over'],
  );
});
test('Quyền đặt hạn mức, xem thông tin chuyển tiền, xem và xóa hóa đơn', async () => {
  const db = new PGlite();
  try {
    for (const file of ['0001_init', '0006_trip_finance'])
      await db.exec(
        readFileSync('supabase/migrations/' + file + '.sql', 'utf8').replace(
          'create extension if not exists pgcrypto;',
          '',
        ),
      );
    const trip = crypto.randomUUID(),
      orgId = crypto.randomUUID(),
      bob = crypto.randomUUID(),
      other = crypto.randomUUID(),
      expense = crypto.randomUUID();
    const org = { userId: crypto.randomUUID() };
    await db.exec(`
 insert into trips(id,organizer_user_id,name,window_start,window_end,status,invite_token_hash) values ('${trip}','${org.userId}','Biển',current_date,current_date,'COLLECTING','abc');
 insert into poll_options(trip_id,position,title,destination,start_date,end_date,est_cost_vnd) values ('${trip}',1,'Biển','Đà Nẵng',current_date,current_date,200);
 update trips set status='FINALIZED',final_option_id=(select id from poll_options);
 insert into members(id,trip_id,is_organizer,display_name,name_key,participation) values ('${orgId}','${trip}',true,'An','an','JOINED'),('${bob}','${trip}',false,'Bình','binh','JOINED'),('${other}','${trip}',false,'Chi','chi','JOINED');
 insert into expenses(id,trip_id,payer_member_id,amount_vnd,description,spent_on,created_by_member_id) values ('${expense}','${trip}','${bob}',100,'Ăn',current_date,'${orgId}');
 insert into expense_shares values ('${expense}','${orgId}',100);
 `);
    const tx = {
      query: async (sql: string, args: unknown[]) => {
        const r = await db.query(sql, args);
        return { rows: r.rows, rowCount: r.rows.length || r.affectedRows };
      },
      release: () => {},
    } as unknown as Tx;
    const ctx = { pool: { connect: async () => tx }, now: () => new Date() } as unknown as Ctx;
    const guest = { sessionToken: await createSession(tx, bob, new Date()) },
      third = { sessionToken: await createSession(tx, other, new Date()) };
    const budget = { amount: 200, previous: null };
    await assert.rejects(saveBudget(ctx, trip, guest, budget), { code: 'ERR_FORBIDDEN' });
    await saveBudget(ctx, trip, org, budget);
    await assert.rejects(saveBudget(ctx, trip, org, budget), { code: 'ERR_VERSION' });
    assert.equal((await getExpenses(ctx, trip, guest)).spendingLimit, 200);
    const details = { bank: 'Test Bank', holder: 'BINH', account: '0012345678' };
    await savePayout(ctx, trip, guest, { details });
    const ledger = await getBalances(ctx, trip, org);
    assert.deepEqual(ledger.destinations[0]?.payout, details);
    assert.ok(!JSON.stringify(await getBalances(ctx, trip, third)).includes(details.account));
    assert.equal(ledger.mine.netVnd, -100);
    const image = (
      await sharp({ create: { width: 100, height: 80, channels: 3, background: 'white' } })
        .jpeg()
        .toBuffer()
    ).toString('base64');
    await assert.rejects(saveReceipt(ctx, trip, guest, expense, { version: 1, image }), {
      code: 'ERR_FORBIDDEN',
    });
    await assert.rejects(saveReceipt(ctx, trip, org, expense, { version: 1, image: 'aaaa' }), {
      code: 'ERR_VALIDATION',
    });
    await saveReceipt(ctx, trip, org, expense, { version: 1, image });
    assert.ok((await getReceipt(ctx, trip, guest, expense)).image.startsWith('/9j/'));
    assert.equal((await getBalances(ctx, trip, org)).mine.netVnd, -100);
    await assert.rejects(saveReceipt(ctx, trip, org, expense, { version: 1, image: null }), {
      code: 'ERR_VERSION',
    });
    await saveReceipt(ctx, trip, org, expense, { version: 2, image: null });
    await assert.rejects(getReceipt(ctx, trip, guest, expense), { code: 'ERR_NOT_FOUND' });
    await eraseFinance(tx, bob);
    assert.equal((await getBalances(ctx, trip, org)).destinations[0]?.payout, null);
  } finally {
    await db.close();
  }
});
