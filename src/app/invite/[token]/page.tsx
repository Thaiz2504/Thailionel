import type { Metadata } from 'next';
import InviteForm from './InviteForm.tsx';

export const metadata: Metadata = {
  title: 'Lời mời tham gia | Chốt Kèo',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InviteForm key={token} token={token} />;
}
