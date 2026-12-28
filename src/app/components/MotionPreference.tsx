'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

const MotionContext = createContext({
  ready: false,
  reduced: true,
  lightweight: true,
  userPaused: false,
  paused: true,
  inputMethod: { current: 'pointer' as 'keyboard' | 'pointer' },
  setUserPaused: (_paused: boolean) => {},
});

export const useMotionPreference = () => useContext(MotionContext);
const motionKey = 'chotkeo:motion-paused';

export default function MotionPreference({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [lightweight, setLightweight] = useState(true);
  const [userPaused, updatePaused] = useState(false);
  function setUserPaused(value: boolean) {
    updatePaused(value);
    try {
      if (value) localStorage.setItem(motionKey, '1');
      else localStorage.removeItem(motionKey);
    } catch {
      /* Keep the in-memory preference if storage is blocked. */
    }
  }
  const paused = reduced || userPaused;
  const inputMethod = useRef<'keyboard' | 'pointer'>('pointer');
  useEffect(() => {
    const keyboard = () => {
      inputMethod.current = 'keyboard';
      document.documentElement.dataset.input = 'keyboard';
    };
    const pointer = () => {
      inputMethod.current = 'pointer';
      document.documentElement.dataset.input = 'pointer';
    };
    window.addEventListener('keydown', keyboard, true);
    window.addEventListener('pointerdown', pointer, true);
    window.addEventListener('touchstart', pointer, { capture: true, passive: true });
    return () => {
      window.removeEventListener('keydown', keyboard, true);
      window.removeEventListener('pointerdown', pointer, true);
      window.removeEventListener('touchstart', pointer, true);
      delete document.documentElement.dataset.input;
    };
  }, []);
  useEffect(() => {
    try {
      updatePaused(localStorage.getItem(motionKey) === '1');
    } catch {
      /* Storage unavailable. */
    }
    const syncMotion = (event: StorageEvent) => {
      if (event.key === motionKey || event.key === null) updatePaused(event.newValue === '1');
    };
    window.addEventListener('storage', syncMotion);
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const compact = matchMedia('(max-width: 768px), (pointer: coarse)');
    const connection = (
      navigator as Navigator & { connection?: EventTarget & { saveData?: boolean; effectiveType?: string } }
    ).connection;
    const update = () => {
      setReduced(query.matches);
      setLightweight(
        compact.matches ||
          !!connection?.saveData ||
          ['slow-2g', '2g'].includes(connection?.effectiveType ?? ''),
      );
      setReady(true);
    };
    update();
    query.addEventListener('change', update);
    compact.addEventListener('change', update);
    connection?.addEventListener('change', update);
    return () => {
      window.removeEventListener('storage', syncMotion);
      query.removeEventListener('change', update);
      compact.removeEventListener('change', update);
      connection?.removeEventListener('change', update);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.motion = paused ? 'paused' : 'active';
    document.documentElement.dataset.motionQuality = lightweight ? 'light' : 'full';
    return () => {
      delete document.documentElement.dataset.motion;
      delete document.documentElement.dataset.motionQuality;
    };
  }, [paused, lightweight]);
  return (
    <MotionContext.Provider
      value={{ ready, reduced, lightweight, userPaused, paused, inputMethod, setUserPaused }}
    >
      {children}
    </MotionContext.Provider>
  );
}
