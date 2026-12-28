import { expenseSchema, updateExpenseSchema, deleteExpenseSchema } from '../../shared/schemas/ledger.ts';
import { parse } from '../../shared/schemas/trip.ts';
import type { Actor } from '../auth/resolveActor.ts';
import type { Ctx, Credentials } from '../ctx.ts';
import { assertFound, withTx, type Tx } from '../db.ts';
import {
  allocateShares,
  computeBalances,
  sharesMatchEqual,
  type Expense,
  type Share,
} from '../domain/money.ts';
import { cleanText } from '../domain/text.ts';
import { isDate, todayVN } from '../domain/window.ts';
import { AppError } from '../errors.ts';
import { audit } from '../repositories/audit.ts';
import {
  listExpenses,
  listLedgerMembers,
  type LedgerExpense,
  type LedgerMember,
} from '../repositories/ledger.ts';
import { isLive } from '../repositories/members.ts';
import { lockAndResolve } from './common.ts';
import { createLedgerEntry, readTripLedger } from './ledger-access.ts';
import { normalizeReceipt } from './finance.ts';
import { z } from 'zod';

type ExpenseInput = ReturnType<typeof expenseSchema.parse>;

const listParticipantIds = (e: LedgerExpense) => [e.payerId, ...e.shares.map((share) => share.memberId)];
const eligible = (m: LedgerMember) => isLive(m) && m.participation !== 'PENDING';
const mayManage = (actor: Actor, me: LedgerMember, expense?: LedgerExpense) =>
  actor.isOrganizer ||
  (me.participation === 'JOINED' && (!expense || expense.created_by_member_id === me.id));

export async function getExpenses(ctx: Ctx, tripId: string, cred: Credentials) {
  return readTripLedger(ctx, tripId, cred, async (tx, trip, actor, now) => {
    const members = await listLedgerMembers(tx, trip.id);
    const expenses = await listExpenses(tx, trip.id);
    const me = members.find((member) => member.id === actor.memberId)!;
    const referenced = new Set(expenses.flatMap(listParticipantIds));
    const final = trip.status === 'FINALIZED';
    const receipts = new Set(
      (await tx.query('select expense_id from expense_receipts where trip_id=$1', [tripId])).rows.map(
        (r) => r.expense_id,
      ),
    );
    const order = new Map(members.map((member, index) => [member.id, index]));
    return {
      today: todayVN(now),
      spendingLimit: trip.spending_limit_vnd ?? null,
      canBudget: actor.isOrganizer && trip.status !== 'CLOSED' && trip.status !== 'CANCELLED',
      canCreate: final && mayManage(actor, me),
      members: members
        .filter((m) => isLive(m) || referenced.has(m.id))
        .map((m) => ({
          id: m.id,
          displayName: m.display_name,
          participation: m.participation,
          active: isLive(m),
        })),
      expenses: expenses.map((e) => ({
        id: e.id,
        hasReceipt: receipts.has(e.id),
        amountVnd: e.amountVnd,
        description: e.description,
        spentOn: e.spent_on,
        payerId: e.payerId,
        version: e.version,
        shares: e.shares,
        canEdit: final && mayManage(actor, me, e),
        splitMode: sharesMatchEqual(
          e.amountVnd,
          e.shares.map((share) => ({ id: share.memberId, joinedAt: order.get(share.memberId)! })),
          e.shares,
        )
          ? ('EQUAL' as const)
          : ('CUSTOM' as const),
      })),
    };
  });
}

function allocate(body: ExpenseInput, members: LedgerMember[], now: Date, previous?: LedgerExpense): Expense {
  if (!isDate(body.spentOn) || body.spentOn.slice(0, 4) === '0000' || body.spentOn > todayVN(now)) {
    throw new AppError('ERR_VALIDATION', 'Ngày chi phải hợp lệ và không sau hôm nay.', { field: 'spentOn' });
  }
  const historicalIds = new Set(previous ? listParticipantIds(previous) : []);
  // Danh sách đã xếp trong PostgreSQL theo thời điểm vào kèo và mã thành viên.
  const byId = new Map(members.map((member, index) => [member.id, { member, index }]));
  const find = (id: string, field: string) => {
    const entry = byId.get(id);
    if (!entry || (!eligible(entry.member) && !historicalIds.has(id))) {
      throw new AppError('ERR_VALIDATION', 'Người trả hoặc người chịu không hợp lệ.', {
        field,
        memberId: id,
      });
    }
    return entry;
  };
  find(body.payerId, 'payerId');
  const people = body.participantIds.map((id) => ({ id, joinedAt: find(id, 'participantIds').index }));
  let shares: Share[];
  try {
    shares = allocateShares(body.amountVnd, people, body.shares);
  } catch {
    throw new AppError(
      'ERR_VALIDATION',
      'Phần chia phải khớp người chịu và có tổng đúng bằng số tiền khoản chi.',
      { field: 'shares' },
    );
  }
  return { payerId: body.payerId, amountVnd: body.amountVnd, deleted: false, shares };
}

function protectInactive(members: LedgerMember[], previous: LedgerExpense, next?: Expense) {
  const inactive = members.filter((member) => !isLive(member));
  if (inactive.length === 0) return;
  const ids = members.map((member) => member.id);
  let before: Map<string, number>, after: Map<string, number>;
  try {
    before = computeBalances(ids, [previous], []);
    after = computeBalances(ids, next ? [next] : [], []);
  } catch {
    throw new AppError('ERR_LEDGER_INVARIANT', 'Sổ cái không cân bằng.');
  }
  if (inactive.some((member) => before.get(member.id) !== after.get(member.id))) {
    throw new AppError('ERR_MEMBER_INACTIVE', 'Thao tác sẽ đổi số dư của người đã bị gỡ hoặc ẩn danh.');
  }
}

async function saveShares(tx: Tx, expenseId: string, shares: Share[]) {
  await tx.query(
    `insert into expense_shares (expense_id, member_id, share_vnd)
                  select $1, member_id, share_vnd from unnest($2::uuid[], $3::bigint[]) as parts(member_id, share_vnd)`,
    [expenseId, shares.map((share) => share.memberId), shares.map((share) => share.shareVnd)],
  );
}

export async function createExpense(
  ctx: Ctx,
  tripId: string,
  cred: Credentials,
  input: unknown,
  key: string,
  requestId?: string,
) {
  const body = parse(expenseSchema, input);
  const description = cleanText(body.description, 'description', 1, 120);
  const payload = {
    ...body,
    description,
    participantIds: [...body.participantIds].sort(),
    ...(body.shares ? { shares: [...body.shares].sort((a, b) => a.memberId.localeCompare(b.memberId)) } : {}),
  };
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    const now = ctx.now();
    return createLedgerEntry(tx, { kind: 'expense', actor, key, payload, now }, async () => {
      if (trip.status !== 'FINALIZED') throw new AppError('ERR_STATE', 'Chỉ nhập khoản chi khi kèo đã chốt.');
      const members = await listLedgerMembers(tx, trip.id);
      if (
        !mayManage(
          actor,
          members.find((m) => m.id === actor.memberId)!,
        )
      )
        throw new AppError('ERR_FORBIDDEN', 'Bạn chưa có quyền thêm khoản chi.');
      const expense = allocate(body, members, now);
      const id = (
        await tx.query<{ id: string }>(
          `insert into expenses (trip_id, payer_member_id, amount_vnd, description, spent_on, created_by_member_id)
         values ($1,$2,$3,$4,$5,$6) returning id`,
          [trip.id, body.payerId, body.amountVnd, description, body.spentOn, actor.memberId],
        )
      ).rows[0]!.id;
      await saveShares(tx, id, expense.shares);
      await audit(tx, {
        tripId: trip.id,
        actorMemberId: actor.memberId,
        action: 'EXPENSE_CREATED',
        entityType: 'expense',
        entityId: id,
        requestId,
      });
      return { id, body: { expenseId: id } };
    });
  });
}

export async function changeExpense(
  ctx: Ctx,
  tripId: string,
  cred: Credentials,
  expenseId: string,
  input: unknown,
  action: 'update' | 'delete',
  requestId?: string,
) {
  const update = action === 'update' ? parse(updateExpenseSchema, input) : null;
  const { version } = update ?? parse(deleteExpenseSchema, input);
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (trip.status !== 'FINALIZED')
      throw new AppError('ERR_STATE', 'Chỉ sửa hoặc xóa khoản chi khi kèo đã chốt.');
    const previous = assertFound((await listExpenses(tx, trip.id, expenseId))[0]);
    const members = await listLedgerMembers(tx, trip.id);
    if (
      !mayManage(
        actor,
        members.find((m) => m.id === actor.memberId)!,
        previous,
      )
    )
      throw new AppError('ERR_FORBIDDEN', 'Bạn không có quyền sửa khoản chi này.');
    if (version !== previous.version)
      throw new AppError('ERR_VERSION', 'Khoản chi đã được cập nhật. Hãy đối chiếu với bản mới.', {
        version: previous.version,
      });
    const now = ctx.now();
    const next = update ? allocate(update, members, now, previous) : undefined;
    protectInactive(members, previous, next);
    if (update && next) {
      const description = cleanText(update.description, 'description', 1, 120);
      await tx.query(
        `update expenses set payer_member_id = $2, amount_vnd = $3, description = $4, spent_on = $5,
                      updated_at = $6, version = version + 1 where id = $1`,
        [previous.id, update.payerId, update.amountVnd, description, update.spentOn, now],
      );
      await tx.query('delete from expense_shares where expense_id = $1', [previous.id]);
      await saveShares(tx, previous.id, next.shares);
    } else {
      await tx.query(
        'update expenses set deleted_at = $2, updated_at = $2, version = version + 1 where id = $1',
        [previous.id, now],
      );
      await tx.query('delete from expense_receipts where expense_id=$1', [previous.id]);
    }
    await audit(tx, {
      tripId: trip.id,
      actorMemberId: actor.memberId,
      action: update ? 'EXPENSE_UPDATED' : 'EXPENSE_DELETED',
      entityType: 'expense',
      entityId: previous.id,
      requestId,
    });
    return { expenseId: previous.id, version: version + 1 };
  });
}

export async function saveReceipt(
  ctx: Ctx,
  tripId: string,
  cred: Credentials,
  expenseId: string,
  input: unknown,
) {
  const { version, image } = parse(
    z.strictObject({ version: z.number().int().positive(), image: z.string().min(4).max(700000).nullable() }),
    input,
  );
  return withTx(ctx, async (tx) => {
    const { trip, actor } = await lockAndResolve(ctx, tx, tripId, cred);
    if (trip.status !== 'FINALIZED') throw new AppError('ERR_STATE');
    const expense = assertFound((await listExpenses(tx, tripId, expenseId))[0]);
    const me = assertFound((await listLedgerMembers(tx, tripId)).find((m) => m.id === actor.memberId));
    if (!mayManage(actor, me, expense)) throw new AppError('ERR_FORBIDDEN');
    if (version !== expense.version)
      throw new AppError('ERR_VERSION', 'Khoản chi đã thay đổi. Hãy kiểm tra lại trước khi lưu hóa đơn.');
    if (image === null) await tx.query('delete from expense_receipts where expense_id=$1', [expenseId]);
    else
      await tx.query(
        `insert into expense_receipts(expense_id,trip_id,uploaded_by,jpeg) values($1,$2,$3,$4)
 on conflict(expense_id) do update set uploaded_by=excluded.uploaded_by,jpeg=excluded.jpeg`,
        [expenseId, tripId, me.id, await normalizeReceipt(image)],
      );
    await tx.query('update expenses set version=version+1,updated_at=$2 where id=$1', [expenseId, ctx.now()]);
    await audit(tx, {
      tripId,
      actorMemberId: me.id,
      action: 'RECEIPT_UPDATED',
      entityType: 'expense',
      entityId: expenseId,
    });
    return { done: true };
  });
}
