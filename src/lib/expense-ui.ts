import { allocateShares, type Share } from '../server/domain/money.ts';

type SearchableExpense = { description: string; payerId: string; amountVnd: number };
export type ExpenseSort = 'DEFAULT' | 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'AMOUNT_ASC';

export function sortExpenses<T extends SearchableExpense & { spentOn: string }>(
  expenses: readonly T[],
  order: ExpenseSort,
): T[] {
  const sorted = [...expenses];
  if (order === 'DATE_DESC') sorted.sort((a, b) => b.spentOn.localeCompare(a.spentOn));
  else if (order === 'DATE_ASC') sorted.sort((a, b) => a.spentOn.localeCompare(b.spentOn));
  else if (order === 'AMOUNT_DESC') sorted.sort((a, b) => b.amountVnd - a.amountVnd);
  else if (order === 'AMOUNT_ASC') sorted.sort((a, b) => a.amountVnd - b.amountVnd);
  return sorted;
}

export function expenseSplitPreview(
  amountText: string,
  participantIds: string[],
  orderedMemberIds: string[],
  mode: 'EQUAL' | 'CUSTOM',
  amounts: Record<string, string>,
) {
  const amount = Number(amountText);
  const people = orderedMemberIds
    .filter((id) => participantIds.includes(id))
    .map((id, index) => ({ id, joinedAt: index }));
  const custom = participantIds.map((memberId) => ({
    memberId,
    shareVnd: amounts[memberId]?.trim() ? Number(amounts[memberId]) : NaN,
  }));
  const allocatedVnd = custom.every(
    (share) => Number.isSafeInteger(share.shareVnd) && share.shareVnd >= 0 && share.shareVnd <= 1_000_000_000,
  )
    ? custom.reduce((total, share) => total + share.shareVnd, 0)
    : null;
  try {
    if (!amountText.trim() || people.length !== participantIds.length)
      throw new Error('INVALID_PARTICIPANTS');
    const shares = allocateShares(amount, people, mode === 'CUSTOM' ? custom : undefined);
    return { valid: true, shares, allocatedVnd: amount, differenceVnd: 0 };
  } catch {
    return {
      valid: false,
      shares: [] as Share[],
      allocatedVnd,
      differenceVnd: Number.isSafeInteger(amount) && allocatedVnd !== null ? amount - allocatedVnd : null,
    };
  }
}

const searchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();

export function filterExpenses<T extends SearchableExpense>(
  expenses: readonly T[],
  query: string,
  payerId: string,
): T[] {
  const words = searchText(query).split(/\s+/).filter(Boolean);
  return expenses.filter(
    (expense) =>
      (payerId === '' || expense.payerId === payerId) &&
      words.every((word) => searchText(expense.description).includes(word)),
  );
}

export function totalExpenses(expenses: readonly SearchableExpense[]): number {
  return expenses.reduce((total, expense) => total + expense.amountVnd, 0);
}

type ExportExpense = SearchableExpense & {
  spentOn: string;
  shares: { memberId: string; shareVnd: number }[];
};

function csvCell(value: string | number): string {
  let text = String(value);
  // Không để dữ liệu do thành viên nhập trở thành công thức khi mở bảng tính.
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+@-]/u.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function expensesCsv(
  expenses: readonly ExportExpense[],
  members: readonly { id: string; displayName: string }[],
): string {
  const names = new Map(members.map((member) => [member.id, member.displayName]));
  const name = (id: string) => names.get(id) ?? 'Thành viên';
  const rows: (string | number)[][] = [
    ['Ngày chi', 'Mô tả', 'Người trả', 'Số tiền (VND)', 'Phần chia (VND)'],
  ];
  for (const expense of expenses)
    rows.push([
      expense.spentOn,
      expense.description,
      name(expense.payerId),
      expense.amountVnd,
      expense.shares.map((share) => `${name(share.memberId)}: ${share.shareVnd}`).join('; '),
    ]);
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
