'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

import { usePageScroll } from './usePageScroll.ts';

export default function PageEffects() {
  const pathname = usePathname();
  const topButton = useRef<HTMLButtonElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const topVisible = useRef(false);
  const scrollTo = usePageScroll(topButton);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let frame = 0,
      range = 0,
      measure = true;
    let checkTimer: ReturnType<typeof setTimeout> | undefined;
    // Hit-test once the viewport settles, never on every frame of a swipe.
    const checkControls = () => {
      const button = topButton.current;
      if (!button || button.hidden || button === document.activeElement) return;
      const box = button.getBoundingClientRect();
      if (!box.width) return;
      const x = box.left + box.width / 2;
      const covered = [box.top + 5, box.top + box.height / 2, box.bottom - 5].some((y) =>
        document
          .elementsFromPoint(x, y)
          .some(
            (node) =>
              node !== button &&
              !button.contains(node) &&
              node.closest(
                'input, select, textarea, button, summary, a[href], [role="switch"], p, h1, h2, h3, dt, dd',
              ),
          ),
      );
      button.toggleAttribute('data-over-control', covered);
    };
    const update = () => {
      if (measure) {
        range = document.documentElement.scrollHeight - innerHeight;
        measure = false;
      }
      const y = Math.max(0, scrollY);
      const ratio = range > 0 ? Math.min(1, y / range) : 0;
      const visible = y > (topVisible.current ? 520 : 600);
      if (progress.current) progress.current.style.transform = `scaleX(${ratio})`;
      clearTimeout(checkTimer);
      if (visible && ring.current) {
        const offset = String(100 - Math.round(ratio * 100));
        if (ring.current.style.strokeDashoffset !== offset) ring.current.style.strokeDashoffset = offset;
        checkTimer = setTimeout(checkControls, 85);
      } else topButton.current?.removeAttribute('data-over-control');
      if (visible !== topVisible.current) {
        topVisible.current = visible;
        setShowTop(visible);
      }
      frame = 0;
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const remeasure = () => {
      measure = true;
      scroll();
    };
    update();
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', remeasure);
    document.addEventListener('focusout', scroll);
    const resize = 'ResizeObserver' in window ? new ResizeObserver(remeasure) : undefined;
    resize?.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(checkTimer);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', remeasure);
      document.removeEventListener('focusout', scroll);
      resize?.disconnect();
    };
  }, [pathname]);

  return (
    <>
      <div ref={progress} className="reading-progress" aria-hidden="true" />
      <button
        ref={topButton}
        type="button"
        className="back-to-top"
        aria-label="Về đầu trang"
        title="Về đầu trang"
        hidden={!showTop}
        onClick={() => {
          scrollTo(0, document.querySelector<HTMLElement>('#main-content'));
        }}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        >
          <circle cx="12" cy="12" r="10" opacity=".18" />
          <circle
            ref={ring}
            cx="12"
            cy="12"
            r="10"
            pathLength="100"
            strokeDasharray="100"
            transform="rotate(-90 12 12)"
          />
          <path d="M12 16V8m-4 4 4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </>
  );
}
