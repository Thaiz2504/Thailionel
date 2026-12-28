import TripList from './TripList.tsx';
import { findTripIdea } from '../../lib/trip-ideas.ts';

export default async function TripsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { idea } = await searchParams;
  const initialIdea = findTripIdea(idea);
  return <TripList key={initialIdea?.id ?? 'default'} initialIdeaId={initialIdea?.id} />;
}
