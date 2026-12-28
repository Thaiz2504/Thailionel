'use client';

import { useRef, type RefObject } from 'react';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

if (typeof window !== 'undefined') gsap.registerPlugin(ScrollToPlugin);

// Only one requested page scroll may own the viewport at a time.
let cancelPageScroll: (() => void) | undefined;

export function usePageScroll(scope: RefObject<HTMLElement | null>) {
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  const ownCancel = useRef<(() => void) | undefined>(undefined);
  const { context, contextSafe } = useGSAP(() => () => ownCancel.current?.(), {
    scope,
    dependencies: [ready, paused, lightweight],
    revertOnUpdate: true,
  });

  return contextSafe((target: HTMLElement | number | null, focus?: HTMLElement | null, center = false) => {
    if (target === null || !scope.current) return;
    cancelPageScroll?.();
    const root = document.documentElement;
    const header = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0;
    // Read layout coordinates, excluding temporary reveal/Flip transforms.
    let layoutTop = 0;
    if (typeof target !== 'number') {
      let element: HTMLElement | null = target;
      while (element) {
        layoutTop += element.offsetTop;
        const parent: HTMLElement | null =
          element.offsetParent instanceof HTMLElement ? element.offsetParent : null;
        if (parent) layoutTop += parent.clientTop;
        element = parent;
      }
    }
    const top =
      typeof target === 'number'
        ? target
        : layoutTop - (center ? Math.max(header + 16, (innerHeight - target.offsetHeight) / 2) : header + 16);
    const y = gsap.utils.clamp(0, Math.max(0, root.scrollHeight - innerHeight), top);
    const finish = () => {
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    };
    if (!ready || paused || inputMethod.current === 'keyboard') {
      window.scrollTo({ top: y, behavior: 'instant' });
      finish();
      return;
    }

    const previous = root.style.getPropertyValue('scroll-behavior');
    const priority = root.style.getPropertyPriority('scroll-behavior');
    root.style.setProperty('scroll-behavior', 'auto', 'important');
    let tween: gsap.core.Tween | undefined;
    let cancelled = false;
    const cancel = () => {
      if (cancelled) return;
      cancelled = true;
      tween?.kill();
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('resize', cancel);
      window.removeEventListener('keydown', onKey);
      if (previous) root.style.setProperty('scroll-behavior', previous, priority);
      else root.style.removeProperty('scroll-behavior');
      if (cancelPageScroll === cancel) cancelPageScroll = undefined;
      if (ownCancel.current === cancel) ownCancel.current = undefined;
    };
    const onKey = (event: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape', 'Tab'].includes(
          event.key,
        )
      )
        cancel();
    };
    ownCancel.current = cancelPageScroll = cancel;
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchstart', cancel, { passive: true });
    window.addEventListener('pointerdown', cancel, { passive: true });
    window.addEventListener('resize', cancel);
    window.addEventListener('keydown', onKey);
    // Scrolling is navigation state: cleanup must stop it, never rewind the viewport.
    // The owned cancel callback handles this tween's lifetime and listeners.
    context.ignore(() => {
      tween = gsap.to(root, {
        scrollTo: { y, autoKill: true },
        duration: lightweight ? 0.22 : 0.48,
        ease: 'power2.out',
        onComplete: () => {
          cancel();
          finish();
        },
        onInterrupt: cancel,
      });
    });
  });
}
