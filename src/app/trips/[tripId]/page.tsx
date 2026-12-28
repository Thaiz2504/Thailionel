import TripRoom from './TripRoom.tsx';

export const metadata = { title: 'Phòng kèo | Chốt Kèo' };

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [{ tripId }, { tab }] = await Promise.all([params, searchParams]);
  return <TripRoom key={tripId} tripId={tripId} showExpenses={tab === 'chi-phi'} />;
}
