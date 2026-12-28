export type PaymentItem = {
  id: string;
  fromId: string;
  toId: string;
  amountVnd: number;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';
  canRespond?: boolean;
};
export type PendingScope = 'mine' | 'respond' | 'all';
export type HistoryStatus = 'ALL' | Exclude<PaymentItem['status'], 'PENDING'>;

export function paymentAttention(items: readonly PaymentItem[], me: string) {
  const pending = items.filter((item) => item.status === 'PENDING');
  const incoming = pending.filter((item) => item.toId === me && item.canRespond);
  const outgoing = pending.filter((item) => item.fromId === me);
  const sum = (rows: PaymentItem[]) => rows.reduce((total, item) => total + item.amountVnd, 0);
  return {
    incomingCount: incoming.length,
    incomingVnd: sum(incoming),
    outgoingCount: outgoing.length,
    outgoingVnd: sum(outgoing),
  };
}

export function filterPending<T extends PaymentItem>(
  items: readonly T[],
  me: string,
  scope: PendingScope,
): T[] {
  return items.filter(
    (item) =>
      item.status === 'PENDING' &&
      (scope === 'all' ||
        (scope === 'respond' ? item.toId === me && item.canRespond : item.fromId === me || item.toId === me)),
  );
}

export function filterPaymentHistory<T extends PaymentItem>(
  items: readonly T[],
  me: string,
  status: HistoryStatus,
  onlyMine: boolean,
): T[] {
  return items.filter(
    (item) =>
      item.status !== 'PENDING' &&
      (status === 'ALL' || item.status === status) &&
      (!onlyMine || item.fromId === me || item.toId === me),
  );
}
