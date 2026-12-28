'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, get, newIdempotencyKey } from '../../lib/api.ts';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';
import TravelIcon from './TravelIcon.tsx';

export function useResource<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: unknown; loading: boolean }>({
    path,
    loading: true,
  });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((prev) => ({ path, data: prev.path === path ? prev.data : undefined, loading: true }));
    get<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setState({ path, data, loading: false });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setState((prev) => ({
            path,
            data:
              prev.path === path && !(error instanceof ApiError && [401, 403, 404].includes(error.status))
                ? prev.data
                : undefined,
            error,
            loading: false,
          }));
      },
    );
    return () => controller.abort();
  }, [path, revision]);

  const reload = useCallback(() => setRevision((n) => n + 1), []);
  // Never expose the previous trip's data while the new path's effect is starting.
  return state.path === path
    ? { data: state.data, error: state.error, loading: state.loading, reload }
    : { data: undefined, error: undefined, loading: true, reload };
}

// Dựa vào giờ server và thời gian đã trôi qua, kể cả khi tab bị tạm dừng.
export function useDeadlineRefresh(
  deadline: string | null | undefined,
  serverTime: string | undefined,
  reload: () => void,
) {
  useEffect(() => {
    if (!deadline || !serverTime) return;
    const delay = Date.parse(deadline) - Date.parse(serverTime);
    if (!Number.isFinite(delay) || delay <= 0) return;
    const started = performance.now();
    let finished = false;
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      if (finished) return;
      clearTimeout(timer);
      const remaining = delay - (performance.now() - started);
      if (remaining <= 0) {
        finished = true;
        reload();
      } else timer = setTimeout(check, Math.min(remaining + 50, 2_147_483_647));
    }
    function onVisible() {
      if (document.visibilityState === 'visible') check();
    }
    check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      finished = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [deadline, serverTime, reload]);
}

export function useRequestKey() {
  const saved = useRef<{ payload: string; key: string } | null>(null);
  return (body: unknown) => {
    const payload = JSON.stringify(body);
    if (saved.current?.payload !== payload) saved.current = { payload, key: newIdempotencyKey() };
    return saved.current.key;
  };
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Không thực hiện được thao tác. Hãy thử lại.';
}

export function Notice({
  error,
  message,
  tone = 'success',
}: {
  error?: unknown;
  message?: string;
  tone?: 'success' | 'info';
}) {
  const scope = useRef<HTMLParagraphElement>(null);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  const text = error ? errorMessage(error) : message;
  const kind = error ? 'error' : 'status';
  useGSAP(
    () => {
      if (!scope.current || !text || !ready || paused || inputMethod.current === 'keyboard') return;
      gsap.fromTo(
        scope.current,
        { opacity: 0.85, y: lightweight ? 2 : 4 },
        {
          opacity: 1,
          y: 0,
          duration: lightweight ? 0.12 : 0.2,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
        },
      );
    },
    { scope, dependencies: [text, kind, ready, paused, lightweight], revertOnUpdate: true },
  );
  if (!text) return null;
  return (
    <p
      ref={scope}
      className={'notice app-feedback' + (error ? ' error' : '')}
      role={error ? 'alert' : 'status'}
    >
      <TravelIcon name={error ? 'warning' : tone === 'info' ? 'help' : 'check'} size={20} />
      <span>{text}</span>
    </p>
  );
}
