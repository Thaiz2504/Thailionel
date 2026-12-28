import type { Tx } from '../db.ts';
import { AppError } from '../errors.ts';
import { computeBalances, type Expense, type Settlement, type Share } from '../domain/money.ts';
import type { MemberRow } from './members.ts';

export type LedgerMember = Pick<
  MemberRow,
  'id' | 'display_name' | 'participation' | 'removed_at' | 'anonymized_at'
>;
export type ExpenseRow = {
  id: string;
  payer_member_id: string;
  amount_vnd: number;
  description: string;
  spent_on: string;
  created_by_member_id: string;
  version: number;
};
export type LedgerExpense = ExpenseRow & Expense;
export type LedgerSettlement = Settlement & { id: string; createdAt: Date; resolvedAt: Date | null };

export type LedgerState = {
  members: LedgerMember[];
  expenses: LedgerExpense[];
  settlements: LedgerSettlement[];
  net: Map<string, number>;
  pendingByMember: Map<string, number>;
  /** Có ai còn số dư khác 0 hoặc có khoản PENDING nào trong kèo. */
  open: boolean;
  /** Riêng một thành viên: còn số dư khác 0 hoặc còn khoản PENDING liên quan. */
  memberOpen(memberId: string): boolean;
};

export async function listLedgerMembers(tx: Tx, tripId: string): Promise<LedgerMember[]> {
  return (
    await tx.query<LedgerMember>(
      `select id, display_name, participation, removed_at, anonymized_at from members
      where trip_id = $1 order by created_at, id`,
      [tripId],
    )
  ).rows;
}

export async function listExpenses(
  tx: Tx,
  tripId: string,
  expenseId: string | null = null,
): Promise<LedgerExpense[]> {
  const params = [tripId, expenseId];
  const filter = 'e.trip_id = $1 and e.deleted_at is null and ($2::uuid is null or e.id = $2)';
  const expenses = (
    await tx.query<ExpenseRow>(
      `select e.id, e.payer_member_id, e.amount_vnd, e.description, e.spent_on, e.created_by_member_id, e.version
       from expenses e where ${filter} order by e.spent_on desc, e.created_at desc, e.id`,
      params,
    )
  ).rows;
  const rows = (
    await tx.query<{ expense_id: string; member_id: string; share_vnd: number }>(
      `select s.expense_id, s.member_id, s.share_vnd from expense_shares s join expenses e on e.id = s.expense_id
      join members m on m.id = s.member_id where ${filter} order by m.created_at, m.id`,
      params,
    )
  ).rows;
  const shares = new Map<string, Share[]>();
  for (const row of rows) {
    const share = { memberId: row.member_id, shareVnd: row.share_vnd };
    const group = shares.get(row.expense_id);
    if (group) group.push(share);
    else shares.set(row.expense_id, [share]);
  }
  return expenses.map((e) => ({
    ...e,
    payerId: e.payer_member_id,
    amountVnd: e.amount_vnd,
    deleted: false,
    shares: shares.get(e.id) ?? [],
  }));
}

export async function listSettlements(
  tx: Tx,
  tripId: string,
  settlementId: string | null = null,
): Promise<LedgerSettlement[]> {
  return (
    await tx.query<{
      id: string;
      from_member_id: string;
      to_member_id: string;
      amount_vnd: number;
      status: Settlement['status'];
      created_at: Date;
      resolved_at: Date | null;
    }>(
      `select id, from_member_id, to_member_id, amount_vnd, status, created_at, resolved_at from settlements
       where trip_id = $1 and ($2::uuid is null or id = $2) order by created_at desc, id`,
      [tripId, settlementId],
    )
  ).rows.map((s) => ({
    id: s.id,
    fromId: s.from_member_id,
    toId: s.to_member_id,
    amountVnd: s.amount_vnd,
    status: s.status,
    createdAt: s.created_at,
    resolvedAt: s.resolved_at,
  }));
}

// Đọc sổ cái từ một ảnh chụp duy nhất rồi tính bằng hàm domain (BR-19). Tổng khác 0 thì dừng và báo ERR_LEDGER_INVARIANT.
export async function loadLedger(tx: Tx, tripId: string): Promise<LedgerState> {
  const members = await listLedgerMembers(tx, tripId);
  const expenses = await listExpenses(tx, tripId);
  const settlements = await listSettlements(tx, tripId);
  let net: Map<string, number>;
  try {
    net = computeBalances(
      members.map((member) => member.id),
      expenses,
      settlements,
    );
  } catch {
    throw new AppError('ERR_LEDGER_INVARIANT', 'Sổ cái không cân bằng.');
  }
  const pendingByMember = new Map<string, number>();
  for (const s of settlements)
    if (s.status === 'PENDING')
      for (const id of [s.fromId, s.toId]) pendingByMember.set(id, (pendingByMember.get(id) ?? 0) + 1);
  const memberOpen = (id: string) => (net.get(id) ?? 0) !== 0 || (pendingByMember.get(id) ?? 0) > 0;
  return {
    members,
    expenses,
    settlements,
    net,
    pendingByMember,
    memberOpen,
    open: [...net.values()].some((v) => v !== 0) || pendingByMember.size > 0,
  };
}
