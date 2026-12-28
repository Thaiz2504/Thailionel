export type Participant = { id: string; joinedAt: number };
export type Share = { memberId: string; shareVnd: number };

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function splitEqually(amountVnd: number, people: Participant[]): Share[] {
  if (!Number.isSafeInteger(amountVnd) || amountVnd < 1 || amountVnd > 1_000_000_000)
    throw new Error('INVALID_AMOUNT');
  if (people.length < 1 || people.length > 30) throw new Error('INVALID_PARTICIPANTS');
  if (new Set(people.map((p) => p.id)).size !== people.length) throw new Error('DUPLICATE_PARTICIPANT');
  const sorted = [...people].sort((a, b) => a.joinedAt - b.joinedAt || byId(a.id, b.id));
  const base = Math.floor(amountVnd / sorted.length);
  const rest = amountVnd % sorted.length;
  return sorted.map((p, i) => ({ memberId: p.id, shareVnd: base + (i < rest ? 1 : 0) }));
}

export function allocateShares(amountVnd: number, people: Participant[], custom?: Share[]): Share[] {
  const equal = splitEqually(amountVnd, people);
  if (custom === undefined) return equal;
  const amounts = new Map(custom.map((share) => [share.memberId, share.shareVnd]));
  if (
    custom.length !== equal.length ||
    amounts.size !== equal.length ||
    custom.some(
      (share) =>
        !Number.isSafeInteger(share.shareVnd) || share.shareVnd < 0 || share.shareVnd > 1_000_000_000,
    ) ||
    equal.some((share) => !amounts.has(share.memberId)) ||
    custom.reduce((total, share) => total + share.shareVnd, 0) !== amountVnd
  )
    throw new Error('INVALID_SHARES');
  return equal.map((share) => ({ memberId: share.memberId, shareVnd: amounts.get(share.memberId)! }));
}

export function sharesMatchEqual(amountVnd: number, people: Participant[], shares: Share[]): boolean {
  const expected = splitEqually(amountVnd, people);
  const amounts = new Map(shares.map((share) => [share.memberId, share.shareVnd]));
  return (
    shares.length === expected.length &&
    amounts.size === expected.length &&
    expected.every((share) => amounts.get(share.memberId) === share.shareVnd)
  );
}

export type Expense = { payerId: string; amountVnd: number; deleted: boolean; shares: Share[] };
export type Settlement = {
  fromId: string;
  toId: string;
  amountVnd: number;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';
};

export function computeBalances(
  memberIds: string[],
  expenses: Expense[],
  settlements: Settlement[],
): Map<string, number> {
  const net = new Map<string, number>(memberIds.map((id) => [id, 0]));
  const add = (id: string, v: number) => {
    const cur = net.get(id);
    if (cur === undefined) throw new Error('LEDGER_INVARIANT');
    net.set(id, cur + v);
  };
  for (const e of expenses) {
    if (e.deleted) continue;
    if (e.shares.reduce((s, x) => s + x.shareVnd, 0) !== e.amountVnd) throw new Error('LEDGER_INVARIANT');
    add(e.payerId, e.amountVnd);
    for (const s of e.shares) add(s.memberId, -s.shareVnd);
  }
  for (const s of settlements) {
    if (s.status !== 'CONFIRMED') continue;
    add(s.fromId, s.amountVnd);
    add(s.toId, -s.amountVnd);
  }
  if ([...net.values()].reduce((a, b) => a + b, 0) !== 0) throw new Error('LEDGER_INVARIANT');
  return net;
}

export function suggestTransfers(net: Map<string, number>) {
  const left = new Map(net);
  const out: { fromId: string; toId: string; amountVnd: number }[] = [];
  const pick = (sign: 1 | -1) =>
    [...left].filter(([, v]) => v * sign > 0).sort((a, b) => (b[1] - a[1]) * sign || byId(a[0], b[0]))[0];
  for (;;) {
    const debtor = pick(-1);
    const creditor = pick(1);
    if (!debtor || !creditor) return out;
    const amountVnd = Math.min(-debtor[1], creditor[1]);
    out.push({ fromId: debtor[0], toId: creditor[0], amountVnd });
    left.set(debtor[0], debtor[1] + amountVnd);
    left.set(creditor[0], creditor[1] - amountVnd);
  }
}

export function settlementCap(
  net: Map<string, number>,
  settlements: Settlement[],
  fromId: string,
  toId: string,
): number {
  const pending = settlements.filter((s) => s.status === 'PENDING');
  const sum = (xs: Settlement[]) => xs.reduce((a, s) => a + s.amountVnd, 0);
  const debtLeft = -(net.get(fromId) ?? 0) - sum(pending.filter((s) => s.fromId === fromId));
  const creditLeft = (net.get(toId) ?? 0) - sum(pending.filter((s) => s.toId === toId));
  return Math.max(0, Math.min(debtLeft, creditLeft));
}
