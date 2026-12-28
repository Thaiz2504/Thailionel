import { enumerateDays, type TripOverview } from './trip-ui.ts';

export function compareOptionWithMe(
  option: Pick<TripOverview['options'][number], 'startDate' | 'endDate' | 'estCostVnd'>,
  me: Pick<TripOverview['me'], 'availableDays' | 'budgetVnd'>,
) {
  const days = enumerateDays(option.startDate, option.endDate);
  const available = new Set(me.availableDays);
  const missingDays = days.filter((day) => !available.has(day));
  return {
    totalDays: days.length,
    matchingDays: days.length - missingDays.length,
    missingDays,
    hasAvailability: available.size > 0,
    budgetDifferenceVnd: me.budgetVnd === null ? null : option.estCostVnd - me.budgetVnd,
  };
}
