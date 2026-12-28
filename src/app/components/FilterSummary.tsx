'use client';

import { useEffect, useRef } from 'react';
import { useMotionPreference } from './MotionPreference.tsx';
import TravelIcon from './TravelIcon.tsx';
import styles from './FilterSummary.module.css';

export type ActiveFilter = { id: string; label: string; onRemove: () => void };

export default function FilterSummary({
  items,
  onReset,
  resetLabel = 'Xóa bộ lọc',
  focusTarget,
  disabled = false,
}: {
  items: ActiveFilter[];
  onReset: () => void;
  resetLabel?: string;
  focusTarget: string;
  disabled?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<number | undefined>(undefined);
  const { inputMethod } = useMotionPreference();
  useEffect(() => () => cancelAnimationFrame(frame.current ?? 0), []);

  function change(update: () => void, index: number) {
    cancelAnimationFrame(frame.current ?? 0);
    const keyboard = inputMethod.current === 'keyboard';
    update();
    if (!keyboard) return;
    // A removed chip must not leave keyboard focus on the document body.
    frame.current = requestAnimationFrame(() => {
      const buttons = root.current?.querySelectorAll<HTMLButtonElement>(
        '[data-filter-remove]:not(:disabled)',
      );
      const next = buttons?.[Math.min(index, buttons.length - 1)];
      (next ?? document.querySelector<HTMLElement>(focusTarget))?.focus({ preventScroll: true });
    });
  }

  if (!items.length) return null;
  return (
    <div ref={root} className={styles.root} role="group" aria-label="Bộ lọc đang áp dụng">
      <ul className={styles.items}>
        {items.map((item, index) => (
          <li key={item.id}>
            <button
              type="button"
              className={styles.chip}
              data-filter-remove={item.id}
              aria-label={'Bỏ lọc: ' + item.label}
              disabled={disabled}
              onClick={() => change(item.onRemove, index)}
            >
              <span>{item.label}</span>
              <TravelIcon name="close" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={'secondary ' + styles.reset}
        disabled={disabled}
        onClick={() => change(onReset, 0)}
      >
        {resetLabel}
      </button>
    </div>
  );
}
