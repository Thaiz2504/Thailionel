import type { ReactNode } from 'react';
import AppMotion from './components/AppMotion.tsx';

export default function Template({ children }: { children: ReactNode }) {
  return <AppMotion>{children}</AppMotion>;
}
