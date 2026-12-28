'use client';

import { useRef } from 'react';
import { gsap, useGSAP } from '../../../lib/gsap-client.ts';
import { useMotionPreference } from '../../components/MotionPreference.tsx';

export default function PollResultBar({
  count,
  total,
  title,
}: {
  count: number;
  total: number;
  title: string;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const ratio = total > 0 ? Math.min(1, Math.max(0, count / total)) : 0;
  const previous = useRef(ratio);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  useGSAP(
    () => {
      const from = previous.current;
      previous.current = ratio;
      if (!ready || paused || from === ratio || !fill.current || inputMethod.current === 'keyboard') return;
      gsap.fromTo(
        fill.current,
        { scaleX: from },
        { scaleX: ratio, duration: lightweight ? 0.14 : 0.22, ease: 'power2.out' },
      );
    },
    { scope, dependencies: [ratio, ready, paused, lightweight], revertOnUpdate: true },
  );
  return (
    <div className="poll-result" ref={scope}>
      <div
        className="poll-result-track"
        role="progressbar"
        aria-label={'Số phiếu cho ' + title}
        aria-valuemin={0}
        aria-valuemax={Math.max(1, total)}
        aria-valuenow={Math.min(Math.max(0, count), Math.max(1, total))}
        aria-valuetext={
          total ? `Có ${count} trên ${total} người bình chọn phương án này` : 'Chưa có người bình chọn'
        }
      >
        <span ref={fill} style={{ transform: `scaleX(${ratio})` }} />
      </div>
      <p>
        {total ? (
          <>
            <strong>{count} phiếu</strong>
            <span> / {total} người đã bình chọn</span>
          </>
        ) : (
          'Chưa có phiếu'
        )}
      </p>
    </div>
  );
}
