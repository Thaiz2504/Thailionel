'use client';

import { useRef, type RefObject } from 'react';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

/** One narrative sequence; the instructions never move or wait for an animation. */
export default function JourneyStoryMotion({ scope }: { scope: RefObject<HTMLElement | null> }) {
  const visited = useRef(false);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();

  useGSAP(
    (_, contextSafe) => {
      const root = scope.current;
      const steps = root?.querySelector<HTMLElement>('.journey-steps');
      if (!root || !steps || !ready) return;
      let sequence: gsap.core.Timeline | undefined;
      const finish = () => {
        if (sequence?.isActive()) sequence.progress(1);
      };
      const observer = new IntersectionObserver(
        contextSafe!(([entry]: IntersectionObserverEntry[]) => {
          if (!entry.isIntersecting) {
            finish();
            return;
          }
          if (visited.current) return;
          visited.current = true;
          // Mark a visit even while paused so enabling effects never replays old content.
          if (paused || lightweight || document.hidden || inputMethod.current === 'keyboard') return;

          sequence = gsap.timeline({ defaults: { ease: 'power2.out' } });
          sequence
            .addLabel('journey')
            .fromTo(
              '.step-route-fill',
              { scaleY: 0, transformOrigin: '50% 0%' },
              {
                scaleY: 1,
                duration: 0.22,
                stagger: 0.17,
                clearProps: 'transform,transformOrigin',
              },
              'journey',
            )
            .fromTo(
              '.step-top > svg',
              { scale: 0.94, opacity: 0.7 },
              {
                scale: 1,
                opacity: 1,
                duration: 0.24,
                stagger: 0.17,
                clearProps: 'transform,opacity',
              },
              'journey',
            );

          // Only photographs still in view participate; portrait layouts keep them static.
          const photos = [...root.querySelectorAll<HTMLImageElement>('.story-collage img')].filter(
            (photo) => {
              // A pending image keeps its native placeholder; only loaded photographs participate.
              if (!photo.complete || !photo.naturalWidth) return false;
              const bounds = photo.getBoundingClientRect();
              return bounds.bottom > 0 && bounds.top < innerHeight;
            },
          );
          if (photos.length)
            sequence.fromTo(
              photos,
              { scale: 1.035 },
              { scale: 1, duration: 0.72, clearProps: 'transform' },
              'journey',
            );
        }),
        { threshold: 0.2 },
      );
      observer.observe(steps);
      const onVisibility = () => {
        if (document.hidden) finish();
      };
      root.addEventListener('focusin', finish);
      window.addEventListener('keydown', finish, true);
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        observer.disconnect();
        root.removeEventListener('focusin', finish);
        window.removeEventListener('keydown', finish, true);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    },
    { scope, dependencies: [ready, paused, lightweight], revertOnUpdate: true },
  );
  return null;
}
