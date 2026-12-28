'use client';

import Image from 'next/image';
import { useEffect, useRef, type ReactNode } from 'react';

export default function StatusCard({
  eyebrow,
  title,
  children,
  focus = false,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  focus?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);
  return (
    <section className="panel status-card" aria-labelledby="page-status-title">
      <div className="status-photo" aria-hidden="true">
        <Image src="/images/escape-coast.jpg" alt="" fill sizes="(max-width: 768px) 95vw, 960px" />
      </div>
      <div className="status-content">
        <h1 id="page-status-title" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p className="small muted">{eyebrow}</p>
        {children}
      </div>
    </section>
  );
}
