import type { Metadata } from 'next';
import RecoverForm from './RecoverForm.tsx';

export const metadata: Metadata = {
  title: 'Khôi phục truy cập | Chốt Kèo',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default function RecoverPage() {
  return <RecoverForm />;
}
