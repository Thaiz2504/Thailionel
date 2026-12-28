'use client';

import { useRef, type ReactNode } from 'react';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

const entrySelector = '.panel, .auth-card, .trip-hero, .trip-metrics, .trip-journey, .ledger-form';

export default function AppMotion({ children }: { children: ReactNode }) {
  const scope = useRef<HTMLDivElement>(null);
  const seen = useRef(new WeakSet<HTMLElement>());
  const introduced = useRef(false);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();

  useGSAP(
    (_context, contextSafe) => {
      const root = scope.current;
      // The discovery page owns its timeline and scroll animations.
      if (!root || root.querySelector('.journey-home')) return;
      root.querySelectorAll<HTMLElement>(entrySelector).forEach((element) => seen.current.add(element));
      if (!ready) return;
      if (paused) {
        introduced.current = true;
        return;
      }
      // Only finish our own entrances when a control receives focus.
      const entrances = new WeakMap<HTMLElement, gsap.core.Tween>();
      function enter(element: HTMLElement, delay = 0) {
        if (inputMethod.current === 'keyboard') return;
        const tween = gsap.fromTo(
          element,
          { opacity: 0.9, y: lightweight ? 4 : 8 },
          {
            opacity: 1,
            y: 0,
            duration: lightweight ? 0.16 : 0.24,
            delay,
            ease: 'power2.out',
            clearProps: 'opacity,transform',
            onComplete: () => {
              entrances.delete(element);
            },
          },
        );
        entrances.set(element, tween);
      }
      if (!introduced.current) {
        introduced.current = true;
        // Keep the full-page sky outside the transformed containing block.
        const lamp = root.querySelector<HTMLElement>('.auth-with-lamp');
        if (!root.contains(document.activeElement) && (lamp || root.offsetHeight <= innerHeight))
          enter(lamp ?? root);
      }
      const reveal = contextSafe!((records: MutationRecord[]) => {
        const added = new Set<HTMLElement>();
        for (const record of records)
          for (const node of record.addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.matches(entrySelector)) added.add(node);
            node.querySelectorAll<HTMLElement>(entrySelector).forEach((element) => added.add(element));
          }
        const targets: HTMLElement[] = [];
        for (const element of added) {
          if (seen.current.has(element) || !root.contains(element)) continue;
          seen.current.add(element);
          let parent = element.parentElement,
            nested = false;
          while (parent && parent !== root) {
            if (added.has(parent)) {
              nested = true;
              break;
            }
            parent = parent.parentElement;
          }
          if (nested || element.contains(document.activeElement) || element.closest('.journey-home, dialog'))
            continue;
          const bounds = element.getBoundingClientRect();
          if (
            bounds.height &&
            bounds.bottom > 0 &&
            bounds.top < innerHeight &&
            bounds.height <= innerHeight
          ) {
            targets.push(element);
            if (targets.length === (lightweight ? 3 : 8)) break;
          }
        }
        if (!entrances.has(root))
          targets.forEach((target, index) => enter(target, lightweight ? 0 : index * 0.025));
      });
      const observer = new MutationObserver(reveal);
      observer.observe(root, { childList: true, subtree: true });
      const revealFocus = (event: FocusEvent) => {
        if (!(event.target instanceof HTMLElement)) return;
        for (let element: HTMLElement | null = event.target; element; element = element.parentElement) {
          entrances.get(element)?.progress(1);
          if (element === root) break;
        }
      };
      root.addEventListener('focusin', revealFocus);
      return () => {
        observer.disconnect();
        root.removeEventListener('focusin', revealFocus);
      };
    },
    { scope, dependencies: [ready, paused, lightweight], revertOnUpdate: true },
  );

  return (
    <div ref={scope} className="route-enter">
      {children}
    </div>
  );
}
