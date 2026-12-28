'use client';

import { useEffect, useRef, useState } from 'react';
import { useMotionPreference } from './MotionPreference.tsx';
import TravelIcon from './TravelIcon.tsx';

export default function HeroTravelVideo({ suspended }: { suspended: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const { userPaused } = useMotionPreference();
  const [inView, setInView] = useState(false);
  const [visible, setVisible] = useState(true);
  const [wanted, setWanted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  // A decorative video never competes with the first screen's image and controls.
  const shouldPlay = wanted && visible && inView && !suspended && !failed;

  // Turning effects off stops playback. Explicit playback never changes site preferences.
  useEffect(() => {
    if (userPaused) setWanted(false);
  }, [userPaused]);

  useEffect(() => {
    const visibility = () => setVisible(!document.hidden);
    visibility();
    document.addEventListener('visibilitychange', visibility);
    const hero = video.current?.closest('.escape-hero');
    const observer =
      'IntersectionObserver' in window
        ? new IntersectionObserver(([entry]) => setInView(!!entry?.isIntersecting), { threshold: 0.12 })
        : undefined;
    if (hero && observer) observer.observe(hero);
    else setInView(true);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let cancelled = false;
    if (shouldPlay) {
      if (!loaded) {
        setLoaded(true);
        return;
      }
      element.play().catch((error: unknown) => {
        if (!cancelled && !(error instanceof DOMException && error.name === 'AbortError')) {
          setWanted(false);
          setMessage('Chưa phát được video. Bạn có thể xem trong khung phim bên dưới.');
        }
      });
    } else element.pause();
    return () => {
      cancelled = true;
      element.pause();
    };
  }, [shouldPlay, loaded, wanted]);

  return (
    <>
      <div className="hero-video-frame" aria-hidden="true">
        <video
          ref={video}
          className={'hero-travel-video' + (hasFrame && !failed ? ' has-frame' : '')}
          src={loaded && !failed ? '/videos/coastal-escape.mp4' : undefined}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => {
            setPlaying(true);
            setHasFrame(true);
            setMessage('');
          }}
          onPause={() => setPlaying(false)}
          onError={() => {
            setFailed(true);
            setPlaying(false);
            setMessage('Video chưa tải được. Ảnh phong cảnh vẫn hiển thị bình thường.');
          }}
        />
      </div>
      <div className="hero-video-controls">
        <button
          type="button"
          className="hero-video-toggle"
          disabled={failed}
          aria-label={playing ? 'Tạm dừng video nền' : 'Phát video nền'}
          onClick={() => {
            setMessage('');
            setWanted(!playing);
          }}
        >
          <TravelIcon name={playing ? 'pause' : 'play'} size={17} />
          {playing ? 'Dừng video nền' : 'Phát video nền'}
        </button>
        {message && <p role="status">{message}</p>}
      </div>
    </>
  );
}
