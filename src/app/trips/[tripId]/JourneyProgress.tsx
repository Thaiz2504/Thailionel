'use client';

import { useRef } from 'react';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { gsap, useGSAP } from '../../../lib/gsap-client.ts';
import { useMotionPreference } from '../../components/MotionPreference.tsx';

if (typeof window !== 'undefined') gsap.registerPlugin(DrawSVGPlugin);

export default function JourneyProgress({ step }: { step: number }) {
  const scope = useRef<SVGSVGElement>(null);
  const line = useRef<SVGPathElement>(null);
  const previous = useRef(step);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  useGSAP(
    () => {
      const from = previous.current;
      previous.current = step;
      if (!ready || paused || from === step || !line.current || inputMethod.current === 'keyboard') return;
      gsap.fromTo(
        line.current,
        { drawSVG: `${(from / 3) * 100}%` },
        {
          drawSVG: `${(step / 3) * 100}%`,
          duration: lightweight ? 0.16 : 0.24,
          ease: 'power2.out',
        },
      );
    },
    { scope, dependencies: [step, ready, paused, lightweight], revertOnUpdate: true },
  );

  // Correct before hydration and when motion is disabled; the ordered list supplies the meaning.
  return (
    <svg
      ref={scope}
      className="journey-progress"
      viewBox="0 0 300 6"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      data-step={step}
    >
      <path d="M0 3H300" stroke="var(--line)" />
      <path ref={line} d="M0 3H300" stroke="var(--accent)" strokeDasharray={`${(step / 3) * 300} 300`} />
    </svg>
  );
}
