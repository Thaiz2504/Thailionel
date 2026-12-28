'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { tripIdeas, ideaTripUrl, type TripIdea } from '../../lib/trip-ideas.ts';
import TravelIcon from './TravelIcon.tsx';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';

const moods = [
  {
    id: 'nature',
    title: 'Cần một khoảng thở',
    note: 'Đổi deadline lấy màu xanh.',
    icon: 'compass',
    color: 'lime',
  },
  {
    id: 'coast',
    title: 'Thèm chút vitamin sea',
    note: 'Để sóng cuốn muộn phiền đi.',
    icon: 'waves',
    color: 'peach',
  },
  {
    id: 'explore',
    title: 'Muốn một điều mới',
    note: 'Đổi góc nhìn, thêm câu chuyện.',
    icon: 'arrow',
    color: 'lilac',
  },
] as const;

export default function MoodTickets() {
  const scope = useRef<HTMLElement>(null);
  const { ready, paused, lightweight, inputMethod } = useMotionPreference();
  const [selected, setSelected] = useState<TripIdea | null>(null);
  const [draw, setDraw] = useState(0);
  useGSAP(
    () => {
      if (!ready || paused || !selected || inputMethod.current === 'keyboard') return;
      gsap.fromTo(
        '.mood-ticket-result',
        { opacity: 0.9, y: lightweight ? 3 : 6 },
        {
          opacity: 1,
          y: 0,
          duration: lightweight ? 0.14 : 0.22,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
        },
      );
    },
    { scope, dependencies: [draw, ready, paused, lightweight], revertOnUpdate: true },
  );
  function choose(vibe: (typeof moods)[number]['id']) {
    const pool = tripIdeas.filter((idea) => idea.vibe === vibe && idea.id !== selected?.id);
    setSelected(pool[Math.floor(Math.random() * pool.length)] ?? null);
    setDraw((value) => value + 1);
  }
  return (
    <section className="mood-section section-shell wrap" ref={scope} aria-labelledby="mood-heading">
      <div className="section-heading">
        <div>
          <h2 id="mood-heading">
            Chọn điểm đến <em>theo sở thích</em>
          </h2>
        </div>
        <p>Chọn một tấm vé để nhận gợi ý. Chọn lại để thử nơi khác.</p>
      </div>
      <div className="mood-playground">
        <div className="mood-choices" role="group" aria-label="Chọn sở thích của nhóm">
          {moods.map((mood) => (
            <button
              type="button"
              key={mood.id}
              className={'mood-choice mood-' + mood.color}
              aria-pressed={selected?.vibe === mood.id}
              onClick={() => choose(mood.id)}
            >
              <span className="mood-symbol" aria-hidden="true">
                <TravelIcon name={mood.icon} size={26} />
              </span>
              <span>
                <strong>{mood.title}</strong>
                <span className="mood-note">{mood.note}</span>
              </span>
              <TravelIcon name="arrow" size={19} />
            </button>
          ))}
        </div>
        <div className="mood-result" aria-live="polite" aria-atomic="true">
          {selected ? (
            <div key={draw} className="mood-ticket-result">
              <div className="ticket-result-image">
                <Image src={selected.image} alt={selected.alt} fill sizes="(max-width: 768px) 100vw, 40vw" />
                <span>Chốt Kèo</span>
              </div>
              <div className="ticket-result-body">
                <h3>{selected.title}</h3>
                <p>{selected.subtitle}</p>
                <div>
                  <span>{selected.days} ngày đổi gió</span>
                  <Link href={ideaTripUrl(selected.id)}>
                    Rủ hội đi thôi <TravelIcon name="arrow" size={17} />
                  </Link>
                </div>
                <span className="ticket-smallprint">Chọn lại để đổi điểm đến.</span>
              </div>
            </div>
          ) : (
            <div className="mood-ticket-empty">
              <div className="ticket-empty-photo">
                <Image
                  src="/images/escape-bay.jpg"
                  alt="Thuyền nhỏ giữa vịnh và những hòn đảo xanh"
                  fill
                  sizes="(max-width: 768px) 100vw, 40vw"
                />
              </div>

              <h3>Hôm nay cả nhóm muốn đi đâu?</h3>
              <span>Mỗi vé gợi ý một điểm đến và số ngày phù hợp.</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
