type Entry = { spentOn: string; payerId: string; amountVnd: number };
export function spending(entries: readonly Entry[], limit: number | null, by: 'spentOn' | 'payerId') {
  const amounts = new Map<string, number>();
  let total = 0;
  for (const entry of entries) {
    total += entry.amountVnd;
    amounts.set(entry[by], (amounts.get(entry[by]) ?? 0) + entry.amountVnd);
  }
  const rows = [...amounts].sort(([a, x], [b, y]) => (by === 'spentOn' ? a.localeCompare(b) : y - x));
  const peak = rows.reduce((n, [, value]) => Math.max(n, value), 0);
  const remaining = limit === null ? null : limit - total;
  const state = !limit
    ? 'unset'
    : total > limit
      ? 'over'
      : total === limit
        ? 'full'
        : total >= limit * 0.8
          ? 'near'
          : 'within';
  return { total, remaining, rows, peak, state };
}
