'use client';

import { useRef, type RefObject } from 'react';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

export default function HomeMotion({ scope }: { scope: RefObject<HTMLElement | null> }) {
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  const introduced = useRef(false);

  useGSAP(
    () => {
      const root = scope.current;
      if (!root || !ready || paused) return;
      root.classList.add('gsap-motion');
      const hero = root.querySelector<HTMLElement>('.escape-hero');
      let intro: gsap.core.Timeline | undefined;
      if (!introduced.current) {
        introduced.current = true;
        if (
          hero &&
          hero.getBoundingClientRect().bottom > 0 &&
          !hero.contains(document.activeElement) &&
          inputMethod.current !== 'keyboard'
        ) {
          intro = gsap
            .timeline({
              defaults: {
                duration: lightweight ? 0.16 : 0.32,
                ease: 'power2.out',
              },
            })
            .fromTo(
              '.escape-copy h1, .escape-copy > p, .escape-action-row, .escape-social',
              { opacity: 0.94, y: lightweight ? 3 : 9 },
              { opacity: 1, y: 0, stagger: lightweight ? 0 : 0.045, clearProps: 'opacity,transform' },
            );
          if (!lightweight)
            intro.fromTo(
              '.hero-flight path:first-child',
              { strokeDashoffset: 60 },
              { strokeDashoffset: 0, duration: 1.1, ease: 'power2.out' },
              0.12,
            );
        }
      }
      // Scrolling never hides content or transforms a section. Finish only our intro on focus.
      const finishIntro = () => {
        if (intro?.isActive()) intro.progress(1);
      };
      root.addEventListener('focusin', finishIntro);
      root.addEventListener('keydown', finishIntro);
      return () => {
        root.removeEventListener('focusin', finishIntro);
        root.removeEventListener('keydown', finishIntro);
        root.classList.remove('gsap-motion');
      };
    },
    { scope, dependencies: [ready, paused, lightweight], revertOnUpdate: true },
  );
  return null;
}
