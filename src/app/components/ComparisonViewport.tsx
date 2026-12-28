'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';
import TravelIcon from './TravelIcon.tsx';

if (typeof window !== 'undefined') gsap.registerPlugin(ScrollToPlugin);

export default function ComparisonViewport({
  children,
  revision,
}: {
  children: ReactNode;
  revision: string;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const tween = useRef<gsap.core.Tween | null>(null);
  const destination = useRef<number | null>(null);
  const regionId = useId();
  const hintId = useId();
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  const [edges, setEdges] = useState({ overflow: false, start: true, end: true });

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = element.scrollWidth - element.clientWidth;
      const next = { overflow: max > 2, start: element.scrollLeft <= 2, end: element.scrollLeft >= max - 2 };
      setEdges((old) =>
        old.overflow === next.overflow && old.start === next.start && old.end === next.end ? old : next,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const stop = () => {
      tween.current?.kill();
      tween.current = null;
      destination.current = null;
    };
    const resize = new ResizeObserver(() => {
      stop();
      schedule();
    });
    resize.observe(element);
    const table = element.querySelector('table');
    if (table) resize.observe(table);
    element.addEventListener('scroll', schedule, { passive: true });
    element.addEventListener('pointerdown', stop, { passive: true });
    element.addEventListener('touchstart', stop, { passive: true });
    element.addEventListener('wheel', stop, { passive: true });
    element.addEventListener('keydown', stop);
    update();
    return () => {
      stop();
      cancelAnimationFrame(frame);
      resize.disconnect();
      element.removeEventListener('scroll', schedule);
      element.removeEventListener('pointerdown', stop);
      element.removeEventListener('touchstart', stop);
      element.removeEventListener('wheel', stop);
      element.removeEventListener('keydown', stop);
    };
  }, [revision]);

  const { context, contextSafe } = useGSAP(
    () => () => {
      tween.current?.kill();
      tween.current = null;
      destination.current = null;
    },
    {
      scope,
      dependencies: [ready, paused, lightweight, revision],
      revertOnUpdate: true,
    },
  );
  const move = contextSafe((direction: number) => {
    const element = viewport.current;
    if (!element) return;
    const from = destination.current ?? element.scrollLeft;
    tween.current?.kill();
    tween.current = null;
    destination.current = null;
    const column =
      element.querySelector('thead th:nth-child(2)')?.getBoundingClientRect().width ??
      element.clientWidth * 0.8;
    const index = direction > 0 ? Math.floor(from / column + 0.01) + 1 : Math.ceil(from / column - 0.01) - 1;
    const x = gsap.utils.clamp(0, Math.max(0, element.scrollWidth - element.clientWidth), index * column);
    if (!ready || paused || inputMethod.current === 'keyboard') {
      element.scrollTo({ left: x, behavior: 'instant' });
      return;
    }
    // Scroll position is navigation state: stop on cleanup, never rewind it.
    context.ignore(() => {
      destination.current = x;
      tween.current = gsap.to(element, {
        scrollTo: { x, autoKill: true },
        duration: lightweight ? 0.18 : 0.24,
        ease: 'power2.out',
        onComplete: () => {
          tween.current = null;
          destination.current = null;
        },
        onInterrupt: () => {
          tween.current = null;
          destination.current = null;
        },
      });
    });
  });

  return (
    <div className="comparison-viewport" ref={scope}>
      <div className="comparison-scroll-controls" hidden={!edges.overflow}>
        <p id={hintId}>Vuốt ngang hoặc dùng nút để xem từng ý tưởng.</p>
        <div>
          <button
            type="button"
            className="secondary comparison-previous"
            aria-label="Xem ý tưởng trước"
            aria-controls={regionId}
            disabled={edges.start}
            onClick={() => move(-1)}
          >
            <TravelIcon name="chevron-left" size={18} />
          </button>
          <button
            type="button"
            className="secondary comparison-next"
            aria-label="Xem ý tưởng tiếp theo"
            aria-controls={regionId}
            disabled={edges.end}
            onClick={() => move(1)}
          >
            <TravelIcon name="chevron-right" size={18} />
          </button>
        </div>
      </div>
      <div
        ref={viewport}
        id={regionId}
        className="comparison-scroll"
        role="region"
        aria-label="Bảng so sánh ý tưởng"
        aria-describedby={edges.overflow ? hintId : undefined}
        tabIndex={0}
      >
        {children}
      </div>
    </div>
  );
}
