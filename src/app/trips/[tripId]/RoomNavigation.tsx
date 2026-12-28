'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { gsap, useGSAP } from '../../../lib/gsap-client.ts';
import { useMotionPreference } from '../../components/MotionPreference.tsx';
import TravelIcon from '../../components/TravelIcon.tsx';

export default function RoomNavigation({
  roomUrl,
  showExpenses,
}: {
  roomUrl: string;
  showExpenses: boolean;
}) {
  const scope = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const previous = useRef<{ x: number; width: number; containerWidth: number; expenses: boolean } | null>(
    null,
  );
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  useGSAP(
    (_context, contextSafe) => {
      const nav = scope.current,
        line = indicator.current;
      if (!nav || !line || !ready || paused) return;
      nav.classList.add('room-nav-motion');
      const align = (animate: boolean) => {
        const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
        if (!active) return;
        const next = {
          x: active.offsetLeft,
          width: active.offsetWidth,
          containerWidth: nav.clientWidth,
          expenses: showExpenses,
        };
        if (
          animate &&
          previous.current &&
          previous.current.containerWidth === next.containerWidth &&
          previous.current.expenses !== showExpenses
        )
          gsap.fromTo(
            line,
            { x: previous.current.x, scaleX: previous.current.width },
            {
              x: next.x,
              scaleX: next.width,
              duration: lightweight ? 0.14 : 0.24,
              ease: 'power2.inOut',
              overwrite: true,
            },
          );
        else {
          gsap.killTweensOf(line);
          gsap.set(line, { x: next.x, scaleX: next.width });
        }
        previous.current = next;
      };
      align(inputMethod.current !== 'keyboard');
      let width = nav.clientWidth;
      const resize = new ResizeObserver(
        contextSafe!(() => {
          if (width !== nav.clientWidth) {
            width = nav.clientWidth;
            align(false);
          }
        }),
      );
      resize.observe(nav);
      return () => {
        resize.disconnect();
        nav.classList.remove('room-nav-motion');
      };
    },
    { scope, dependencies: [roomUrl, showExpenses, ready, paused, lightweight], revertOnUpdate: true },
  );

  return (
    <nav className="room-nav" ref={scope} aria-label="Nội dung kèo">
      <Link href={roomUrl} aria-current={showExpenses ? undefined : 'page'}>
        <TravelIcon name="compass" size={18} />
        Tổng quan
      </Link>
      <Link href={roomUrl + '?tab=chi-phi'} aria-current={showExpenses ? 'page' : undefined}>
        <TravelIcon name="wallet" size={18} />
        Chi phí
      </Link>
      <span ref={indicator} className="room-nav-indicator" aria-hidden="true" />
    </nav>
  );
}
