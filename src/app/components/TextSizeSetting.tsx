'use client';

import { useLayoutEffect, useState } from 'react';

const storageKey = 'chotkeo:text-size';
const options = [
  ['compact', 'Gọn'],
  ['auto', 'Tự động'],
  ['large', 'Lớn'],
] as const;
type Size = (typeof options)[number][0];

function applySize(size: Size) {
  if (size === 'auto') delete document.documentElement.dataset.textSize;
  else document.documentElement.dataset.textSize = size;
}

export default function TextSizeSetting() {
  const [size, setSize] = useState<Size>('auto');
  useLayoutEffect(() => {
    const read = () => {
      try {
        const saved = localStorage.getItem(storageKey);
        const value = options.find(([id]) => id === saved)?.[0] ?? 'auto';
        applySize(value);
        setSize(value);
      } catch {
        /* The current tab can still change the text size. */
      }
    };
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) read();
    };
    read();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function choose(value: Size) {
    applySize(value);
    setSize(value);
    try {
      if (value === 'auto') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, value);
    } catch {
      /* In-memory only. */
    }
  }

  return (
    <fieldset className="text-size-setting">
      <legend>Cỡ chữ trên máy tính</legend>
      <div>
        {options.map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name="text-size"
              value={value}
              checked={size === value}
              onChange={() => choose(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
