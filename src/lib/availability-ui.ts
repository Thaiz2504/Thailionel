import { enumerateDays, isWeekend, type TripOverview } from './trip-ui.ts';

export function groupAvailability(data: Pick<TripOverview, 'trip' | 'availabilityByDay'>) {
  const counts = new Map(data.availabilityByDay.map((item) => [item.day, item.count]));
  return enumerateDays(data.trip.windowStart, data.trip.windowEnd).map((day) => ({
    day,
    count: counts.get(day) ?? 0,
    weekend: isWeekend(day),
  }));
}

export function busiestDays(days: ReturnType<typeof groupAvailability>, limit = 3) {
  return days
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || a.day.localeCompare(b.day))
    .slice(0, limit);
}
