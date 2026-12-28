'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

export default function PageContent({ children }: { children: ReactNode }) {
  // Discovery owns its main landmark so its sections remain direct children.
  // Application pages share the same landmark and skip-link destination here.
  if (usePathname() === '/') return <div className="page">{children}</div>;
  return (
    <main className="page" id="main-content" tabIndex={-1}>
      {children}
    </main>
  );
}
