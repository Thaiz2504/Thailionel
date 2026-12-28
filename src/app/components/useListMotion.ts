'use client';

import { useRef, type RefObject } from 'react';
import { Flip } from 'gsap/Flip';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

if (typeof window !== 'undefined') gsap.registerPlugin(Flip);

// A sort can involve hundreds of expenses. Only measure Flip state for nearby rows.
function nearbyRows(root: HTMLElement, selector: string) {
  const targets: HTMLElement[] = [];
  const bottom = innerHeight + 80;
  for (const row of root.querySelectorAll<HTMLElement>(selector)) {
    const box = row.getBoundingClientRect();
    if (box.top >= bottom || targets.length >= 12) break;
    if (box.height && box.bottom > -80) targets.push(row);
  }
  return targets;
}

export function useListMotion(
  scope: RefObject<HTMLElement | null>,
  revision: string,
  selector = '.trip-result-row',
) {
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  const saved = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const requested = useRef(false);
  const { contextSafe } = useGSAP(
    () => {
      const state = saved.current,
        animate = requested.current;
      saved.current = null;
      requested.current = false;
      if (!ready || paused || !animate || !scope.current || gsap.isTweening(scope.current)) return;
      const rows = nearbyRows(scope.current, selector);
      if (!rows.length) return;
      if (state && !lightweight)
        Flip.from(state, {
          targets: rows,
          duration: 0.22,
          ease: 'power2.out',
          prune: true,
          onEnter: (elements) =>
            gsap.fromTo(
              elements,
              { opacity: 0.85, y: 4 },
              { opacity: 1, y: 0, duration: 0.16, clearProps: 'opacity,transform' },
            ),
        });
      else
        gsap.fromTo(
          rows,
          { opacity: 0.9, y: 3 },
          { opacity: 1, y: 0, duration: 0.14, clearProps: 'opacity,transform' },
        );
    },
    { scope, dependencies: [revision, ready, paused, lightweight, selector], revertOnUpdate: true },
  );
  return contextSafe(() => {
    if (!ready || paused || inputMethod.current === 'keyboard') {
      saved.current = null;
      requested.current = false;
      return;
    }
    const rows = !lightweight && scope.current ? nearbyRows(scope.current, selector) : [];
    saved.current = rows.length ? Flip.getState(rows) : null;
    requested.current = true;
  });
}
