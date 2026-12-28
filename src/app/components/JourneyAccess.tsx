'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, type ReactNode } from 'react';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';
import TravelIcon from './TravelIcon.tsx';

export default function JourneyAccess({
  kind,
  children,
}: {
  kind: 'invite' | 'recover';
  children: ReactNode;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const introduced = useRef(false);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  useGSAP(
    () => {
      if (!ready || introduced.current) return;
      introduced.current = true;
      if (paused || lightweight || inputMethod.current === 'keyboard') return;
      gsap.fromTo(
        '.access-visual img',
        { scale: 1.025 },
        { scale: 1, duration: 0.45, ease: 'power2.out', clearProps: 'transform' },
      );
    },
    { scope, dependencies: [ready, paused, lightweight], revertOnUpdate: true },
  );
  return (
    <div className="journey-access" data-kind={kind} ref={scope}>
      <aside className="access-visual" aria-hidden="true">
        <Image src="/images/escape-coast.jpg" alt="" fill sizes="(max-width: 768px) 95vw, 45vw" />
        <div className="access-visual-copy">
          <TravelIcon name={kind === 'invite' ? 'compass' : 'waves'} size={32} />
          <p>{kind === 'invite' ? 'Có hẹn cùng nhau.' : 'Hẹn gặp lại cả nhóm.'}</p>
        </div>
      </aside>
      <section className="panel access-main">
        {children}
        <div className="access-return">
          <Link href="/">
            <TravelIcon name="chevron-left" size={17} />
            Về trang chủ
          </Link>
        </div>
      </section>
    </div>
  );
}
