'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import TravelIcon from './TravelIcon.tsx';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

export default function TravelFilm({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const releaseDialog = useRef<(() => void) | null>(null);
  const [playback, setPlayback] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [closing, setClosing] = useState(false);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();

  useGSAP(
    () => {
      const element = dialog.current;
      if (!element || !open) return;
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const overflow = document.body.style.overflow;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        video.current?.pause();
        document.body.style.overflow = overflow;
        if (element.open) element.close();
        opener.current?.focus({ preventScroll: true });
      };
      releaseDialog.current = release;
      setPlayback('loading');
      element.showModal();
      document.body.style.overflow = 'hidden';
      return () => {
        release();
        if (releaseDialog.current === release) releaseDialog.current = null;
      };
    },
    { scope: dialog, dependencies: [open], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (!open || !dialog.current) return;
      if (ready && !paused && inputMethod.current !== 'keyboard')
        gsap.fromTo(
          dialog.current,
          { opacity: 0.8, y: lightweight ? 6 : 14, scale: lightweight ? 1 : 0.98 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: lightweight ? 0.18 : 0.28,
            ease: 'power2.out',
            clearProps: 'opacity,transform',
          },
        );
    },
    { scope: dialog, dependencies: [open, ready, paused, lightweight], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (open && closing && dialog.current) {
        video.current?.pause();
        const finish = () => {
          releaseDialog.current?.();
          setClosing(false);
          onOpenChange(false);
        };
        if (!ready || paused || inputMethod.current === 'keyboard') {
          finish();
          return;
        }
        // Retarget the current entry position rather than reverting it first.
        gsap.to(dialog.current, {
          opacity: 0,
          y: lightweight ? 4 : 10,
          scale: lightweight ? 1 : 0.985,
          duration: lightweight ? 0.12 : 0.18,
          ease: 'power2.out',
          overwrite: true,
          onComplete: finish,
        });
      }
    },
    { scope: dialog, dependencies: [open, closing, ready, paused, lightweight], revertOnUpdate: true },
  );

  function requestClose() {
    if (open && !closing) setClosing(true);
  }

  return (
    <>
      <section
        className="travel-film-section section-shell wrap"
        id="phim-chuyen-di"
        aria-labelledby="film-heading"
      >
        <div className="film-editorial">
          <h2 id="film-heading">
            Phim ngắn <em>bên bờ biển</em>
          </h2>
          <p>Dành 14 giây ngắm những con sóng nối nhau tràn lên bờ cát, từ góc nhìn trên cao.</p>
          <button type="button" className="film-text-play" onClick={() => onOpenChange(true)}>
            <TravelIcon name="play" size={18} /> Xem phim ngắn
          </button>
        </div>
        <button
          type="button"
          className="film-preview"
          onClick={() => onOpenChange(true)}
          aria-label="Xem phim ngắn: Theo tiếng sóng, thời lượng 0:14"
        >
          <Image
            className="film-preview-image"
            src="/images/travel-film.jpg"
            alt="Sóng biển trắng xóa trải dài trên bờ cát nhìn từ trên cao"
            fill
            sizes="(max-width: 768px) 95vw, (max-width: 1440px) 60vw, 840px"
          />
          <span className="film-preview-shade" />
          <span className="film-play-disc">
            <TravelIcon name="play" size={27} />
          </span>
          <span className="film-duration">0:14</span>
        </button>
      </section>
      <dialog
        ref={dialog}
        className="travel-film-dialog"
        aria-labelledby="film-dialog-title"
        aria-describedby="film-dialog-description"
        onCancel={(event) => {
          event.preventDefault();
          requestClose();
        }}
        onClose={() => {
          if (!dialog.current?.open) {
            releaseDialog.current?.();
            setClosing(false);
            onOpenChange(false);
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) requestClose();
        }}
      >
        <div className="film-dialog-content">
          <div className="film-dialog-heading">
            <div>
              <h2 id="film-dialog-title">Theo tiếng sóng.</h2>
            </div>
            <button
              type="button"
              className="film-dialog-close"
              aria-label="Đóng phim"
              disabled={closing}
              onClick={requestClose}
            >
              <TravelIcon name="close" />
            </button>
          </div>
          <video
            key={attempt}
            ref={video}
            src={open ? '/videos/coastal-escape.mp4' : undefined}
            poster={open ? '/images/travel-film.jpg' : undefined}
            controls
            autoPlay
            muted
            playsInline
            preload="none"
            onCanPlay={() => setPlayback('ready')}
            onWaiting={() => setPlayback('loading')}
            onPlaying={() => setPlayback('ready')}
            onError={() => {
              if (open) setPlayback('failed');
            }}
            aria-label="Phim ngắn phong cảnh sóng biển, không âm thanh"
          >
            <track src="/videos/coastal-escape.vi.vtt" kind="captions" srcLang="vi" label="Mô tả cảnh" />
          </video>
          {playback === 'failed' && (
            <div className="film-failure">
              <p role="alert">Chưa tải được phim. Hãy kiểm tra kết nối.</p>
              <button
                type="button"
                className="secondary"
                disabled={closing}
                onClick={() => {
                  dialog.current?.querySelector<HTMLButtonElement>('.film-dialog-close')?.focus();
                  setPlayback('loading');
                  setAttempt((value) => value + 1);
                }}
              >
                <TravelIcon name="refresh" size={18} /> Thử lại
              </button>
            </div>
          )}
          <p id="film-dialog-description" role="status">
            {playback === 'loading' ? 'Đang tải phim…' : '14 giây · Không âm thanh · Có phụ đề mô tả cảnh'}
          </p>
        </div>
      </dialog>
    </>
  );
}
