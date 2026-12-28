'use client';

import { useRef } from 'react';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

export default function FooterShore() {
  const shore = useRef<HTMLDivElement>(null);
  const visited = useRef(false);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  useGSAP(
    (_, contextSafe) => {
      if (!ready || paused || visited.current || !shore.current) return;
      const observer = new IntersectionObserver(
        contextSafe!(([entry]: IntersectionObserverEntry[]) => {
          if (!entry.isIntersecting || visited.current) return;
          visited.current = true;
          observer.disconnect();
          if (inputMethod.current === 'keyboard') return;
          gsap.from('.shore-sail', {
            x: lightweight ? -12 : -42,
            rotation: -5,
            duration: lightweight ? 0.38 : 0.85,
            transformOrigin: '50% 100%',
            ease: 'power2.out',
            clearProps: 'transform,transformOrigin',
          });
        }),
      );
      observer.observe(shore.current);
      return () => observer.disconnect();
    },
    { scope: shore, dependencies: [ready, paused, lightweight], revertOnUpdate: true },
  );

  return (
    <div ref={shore} className="footer-shore" aria-hidden="true">
      <svg viewBox="0 0 1440 76" preserveAspectRatio="none" width="100%" height="100%">
        <path fill="#b4e3f2" d="M0 39Q210 83 476 45T978 41T1440 30V76H0Z" />
        <path fill="#589fbc" d="M0 52Q240 22 527 57T1020 50T1440 48V76H0Z" />
        <path fill="currentColor" d="M0 55Q190 83 434 57T930 59T1440 49V76H0Z" />
      </svg>
      <svg className="shore-sail" viewBox="0 0 48 52" fill="currentColor">
        <path d="M22 1v39H3Q18 22 22 1M25 9v31h19Z" fill="var(--accent)" />
        <path d="M0 43h48l-9 7H8Z" />
      </svg>
    </div>
  );
}
