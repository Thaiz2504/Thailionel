'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import TextSizeSetting from './TextSizeSetting.tsx';
import ToggleMark from './ToggleMark.tsx';
import TravelIcon from './TravelIcon.tsx';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';
import { useMotionPreference } from './MotionPreference.tsx';
import { usePathname } from 'next/navigation';

export default function SiteNavigation() {
  const scope = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const settings = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState('');
  const inTrips = pathname === '/trips' || pathname.startsWith('/trips/');
  const entered = useRef(false);
  const { ready, paused, reduced, lightweight, setUserPaused, inputMethod } = useMotionPreference();
  useGSAP(
    () => {
      if (!open) {
        entered.current = false;
        return;
      }
      if (!ready || entered.current) return;
      entered.current = true;
      if (paused || inputMethod.current === 'keyboard') return;
      gsap.fromTo(
        '.mobile-navigation',
        { opacity: 0.75, y: -5 },
        {
          opacity: 1,
          y: 0,
          duration: 0.16,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
        },
      );
    },
    { scope, dependencies: [open, ready, paused], revertOnUpdate: true },
  );
  useEffect(() => {
    const screen = matchMedia('(max-width: 48rem)');
    const resize = () => setOpen(false);
    screen.addEventListener('change', resize);
    return () => screen.removeEventListener('change', resize);
  }, []);
  const close = () => setOpen(false);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    setSection('');
    if (pathname !== '/') return;
    // Observe a narrow band below the header instead of measuring on each scroll.
    const targets = document.querySelectorAll('#kham-pha, #cach-hoat-dong, #hoi-dap');
    let observer: IntersectionObserver;
    const observe = () => {
      observer?.disconnect();
      const line = Math.floor(Math.max(100, innerHeight * 0.32));
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const id = entry.target.id;
            setSection((previous) => (entry.isIntersecting ? id : previous === id ? '' : previous));
          }
        },
        { rootMargin: `-${line}px 0px -${Math.max(0, innerHeight - line - 2)}px 0px` },
      );
      targets.forEach((target) => observer.observe(target));
    };
    observe();
    window.addEventListener('resize', observe);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', observe);
    };
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (
        event.target instanceof Element &&
        !event.target.closest('.mobile-navigation, .mobile-menu-toggle, .settings-trigger')
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        (settings.current?.offsetWidth ? settings : toggle).current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <header className="site-header nav" ref={scope}>
      <nav className="site-nav wrap" aria-label="Điều hướng chính">
        <Link className="brand" href="/" onClick={close}>
          <span aria-hidden="true">
            <TravelIcon name="arrow" size={28} />
          </span>{' '}
          Chốt Kèo
          <span className="brand-dot" aria-hidden="true">
            .
          </span>
        </Link>
        <div className="nav-links">
          <Link
            className="nav-discover"
            href="/#kham-pha"
            aria-current={section === 'kham-pha' ? 'location' : undefined}
          >
            Khám phá
          </Link>
          <Link
            className="nav-discover"
            href="/#cach-hoat-dong"
            aria-current={section === 'cach-hoat-dong' ? 'location' : undefined}
          >
            Cách hoạt động
          </Link>
          <Link
            className="nav-discover"
            href="/#hoi-dap"
            aria-current={section === 'hoi-dap' ? 'location' : undefined}
          >
            Hỏi đáp
          </Link>
          <Link
            className="nav-trips"
            href="/trips"
            aria-current={inTrips ? 'location' : undefined}
            onClick={close}
          >
            Kèo của tôi <TravelIcon name="arrow" size={17} />
          </Link>
        </div>
        <button
          ref={toggle}
          type="button"
          className="mobile-menu-toggle secondary"
          aria-label={open ? 'Đóng điều hướng' : 'Mở điều hướng'}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          onClick={() => setOpen(!open)}
        >
          <TravelIcon name={open ? 'close' : 'menu'} />
        </button>
        <button
          ref={settings}
          type="button"
          className="settings-trigger secondary"
          aria-label="Cài đặt giao diện"
          title="Cài đặt giao diện"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          onClick={() => setOpen(!open)}
        >
          <TravelIcon name="settings" />
        </button>
      </nav>
      <nav
        id="mobile-navigation"
        className="mobile-navigation"
        aria-label="Điều hướng và cài đặt giao diện"
        hidden={!open}
      >
        <Link
          href="/#kham-pha"
          aria-current={section === 'kham-pha' ? 'location' : undefined}
          onClick={close}
        >
          <TravelIcon name="compass" />
          Khám phá ý tưởng
        </Link>
        <Link
          href="/#cach-hoat-dong"
          aria-current={section === 'cach-hoat-dong' ? 'location' : undefined}
          onClick={close}
        >
          <TravelIcon name="users" />
          Cách hoạt động
        </Link>
        <Link href="/#hoi-dap" aria-current={section === 'hoi-dap' ? 'location' : undefined} onClick={close}>
          <TravelIcon name="help" />
          Hỏi đáp
        </Link>
        <Link href="/trips" aria-current={inTrips ? 'location' : undefined} onClick={close}>
          <TravelIcon name="calendar" />
          Kèo của tôi
        </Link>
        <section className="appearance-settings" aria-labelledby="appearance-title">
          <h2 id="appearance-title">Cài đặt giao diện</h2>
          <TextSizeSetting />
          <button
            className="motion-toggle"
            type="button"
            role="switch"
            aria-checked={!paused}
            aria-describedby="motion-info"
            disabled={!ready || reduced}
            onClick={() => setUserPaused(!paused)}
          >
            Hiệu ứng chuyển động
            <ToggleMark checked={!paused} />
          </button>
          <p id="motion-info">
            {reduced
              ? 'Thiết bị đang bật chế độ giảm chuyển động.'
              : paused
                ? 'Đã tắt hiệu ứng.'
                : lightweight
                  ? 'Đang dùng hiệu ứng nhẹ cho thiết bị này.'
                  : 'Tự động điều chỉnh theo thiết bị.'}
          </p>
        </section>
      </nav>
    </header>
  );
}
