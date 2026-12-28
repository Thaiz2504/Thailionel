import type { Ctx, Credentials } from '../ctx.ts';
import { settlementCap, suggestTransfers } from '../domain/money.ts';
import { loadLedger } from '../repositories/ledger.ts';
import { isLive } from '../repositories/members.ts';
import { canSettle, readTripLedger } from './ledger-access.ts';
import { payoutMap } from './finance.ts';

export async function getBalances(ctx: Ctx, tripId: string, cred: Credentials) {
  return readTripLedger(ctx, tripId, cred, async (tx, trip, actor) => {
    const { members, expenses, settlements, net } = await loadLedger(tx, trip.id);
    const me = actor.memberId;
    const activeIds = new Set(members.filter(isLive).map((member) => member.id));
    const openForPayments = canSettle(trip.status);
    const cap = (fromId: string, toId: string) => settlementCap(net, settlements, fromId, toId);
    const related = new Set(settlements.flatMap((item) => [item.fromId, item.toId]));
    const balances = members
      .map((member) => ({
        memberId: member.id,
        displayName: member.display_name,
        active: activeIds.has(member.id),
        netVnd: net.get(member.id)!,
      }))
      .filter((b) => b.active || b.netVnd !== 0 || related.has(b.memberId));
    const suggestions = suggestTransfers(net).map((transfer) => {
      const { fromId, toId } = transfer;
      const available = activeIds.has(fromId) && activeIds.has(toId);
      return {
        ...transfer,
        active: available,
        maxRecordableVnd: available && openForPayments ? cap(fromId, toId) : 0,
      };
    });
    const destinations =
      openForPayments && (net.get(me) ?? 0) < 0
        ? balances
            .filter((b) => b.active && b.netVnd > 0)
            .map((b) => ({ toId: b.memberId, maxVnd: cap(me, b.memberId) }))
            .filter((b) => b.maxVnd > 0)
        : [];
    const mine = { netVnd: net.get(me)!, paidVnd: 0, shareVnd: 0, sentVnd: 0, receivedVnd: 0 };
    for (const expense of expenses) {
      if (expense.payerId === me) mine.paidVnd += expense.amountVnd;
      mine.shareVnd += expense.shares.find((s) => s.memberId === me)?.shareVnd ?? 0;
    }
    for (const item of settlements) {
      if (item.status !== 'CONFIRMED') continue;
      if (item.fromId === me) mine.sentVnd += item.amountVnd;
      if (item.toId === me) mine.receivedVnd += item.amountVnd;
    }
    const payouts = await payoutMap(tx, tripId, [me, ...destinations.map((d) => d.toId)]);
    return {
      balances,
      myPayout: payouts.get(me) ?? null,
      canSetPayout: openForPayments,
      suggestions,
      destinations: destinations.map((d) => ({ ...d, payout: payouts.get(d.toId) ?? null })),
      mine,
      settlements: settlements.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        resolvedAt: item.resolvedAt?.toISOString() ?? null,
        canRespond: openForPayments && item.status === 'PENDING' && item.toId === me,
        canCancel: openForPayments && item.status === 'PENDING' && item.fromId === me,
      })),
    };
  });
}
