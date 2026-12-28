import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Kèo của tôi | Chốt Kèo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function TripsLayout({ children }: { children: ReactNode }) {
  return children;
}
