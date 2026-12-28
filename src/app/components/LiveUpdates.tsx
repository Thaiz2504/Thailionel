'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import ToggleMark from './ToggleMark.tsx';

export default function LiveUpdates({
  refresh,
  blocked,
  scope,
  intervalMs = 15_000,
}: {
  refresh: () => void;
  blocked: boolean;
  scope: RefObject<HTMLElement | null>;
  intervalMs?: number;
}) {
  const [enabled, setEnabled] = useState(true);
  const description = useId();
  const [offline, setOffline] = useState(false);
  const [editing, setEditing] = useState(false);
  const latest = useRef({ refresh, blocked });
  useEffect(() => {
    latest.current = { refresh, blocked };
  }, [refresh, blocked]);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    function tick() {
      const root = scope.current;
      if (!root || document.hidden || !navigator.onLine) return;
      const hasDraft = !!root.querySelector('[data-unsaved="true"], form :is(input, select, textarea):focus');
      setEditing(hasDraft);
      if (!hasDraft && !latest.current.blocked) latest.current.refresh();
    }
    function schedule(resume = true) {
      clearInterval(timer);
      setOffline(!navigator.onLine);
      if (document.hidden || !navigator.onLine) return;
      if (resume) tick();
      timer = setInterval(tick, intervalMs);
    }
    const sync = () => schedule();
    schedule(false);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [enabled, intervalMs, scope]);

  const state = !enabled ? 'off' : offline ? 'offline' : editing ? 'editing' : 'on';
  const messages = {
    off: 'Đã tắt tự cập nhật. Bạn có thể làm mới thủ công.',
    offline: 'Mất kết nối. Sẽ tự cập nhật khi có mạng trở lại.',
    editing: 'Tạm dừng để giữ nội dung bạn đang chỉnh sửa.',
    on: 'Tạm dừng khi bạn chỉnh sửa hoặc rời khỏi thẻ này.',
  };
  return (
    <div className="live-updates" data-state={state}>
      <label className="live-switch">
        <input
          className="sr-only"
          type="checkbox"
          role="switch"
          checked={enabled}
          aria-describedby={description}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        Tự cập nhật mỗi {intervalMs / 1000} giây
        <ToggleMark checked={enabled} />
      </label>
      <p className="small muted" id={description} role="status">
        {messages[state]}
      </p>
    </div>
  );
}

export function markUnsaved(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const form = target.closest('form');
  if (form) form.dataset.unsaved = 'true';
}
