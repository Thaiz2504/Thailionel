'use client';

import { useReportWebVitals } from 'next/web-vitals';

// Only expose numeric measurements to local observers, never URLs or DOM entries.
function report({ name, value }: { name: string; value: number }) {
  if (Number.isFinite(value)) window.dispatchEvent(new CustomEvent('ck-vital', { detail: { name, value } }));
}

export default function WebVitals() {
  useReportWebVitals(report);
  return null;
}
