'use client';

import { type RefObject } from 'react';
import { gsap, useGSAP } from '../../lib/gsap-client.ts';

// Shared geometry keeps the visible cone and plaintext clipping synchronized.
export function useLampMotion(
  scope: RefObject<HTMLDivElement | null>,
  lamp: RefObject<HTMLButtonElement | null>,
  beam: RefObject<HTMLSpanElement | null>,
  reveal: RefObject<HTMLSpanElement | null>,
  active: boolean,
  revision: string,
) {
  useGSAP(
    () => {
      const group = scope.current,
        button = lamp.current,
        light = beam.current,
        text = reveal.current;
      const field = group?.querySelector<HTMLElement>('.password-field');
      const icon = button?.querySelector<SVGElement>('.auth-lamp-icon');
      if (!active || !group || !button || !light || !text || !field || !icon) return;
      // A "length" property makes this object look like an array to GSAP.
      const position = { angle: 0, reach: 32 };
      let frame = 0,
        last: { x: number; y: number } | null = null;
      let ox = 0,
        oy = 0,
        width = 0,
        height = 0,
        revealLeft = 0,
        revealTop = 0;
      const measure = () => {
        ox = button.offsetLeft + button.offsetWidth / 2 - 10;
        oy = button.offsetTop + button.offsetHeight / 2;
        width = field.offsetWidth;
        height = field.offsetHeight;
        revealLeft = text.offsetLeft;
        revealTop = text.offsetTop;
        light.style.right = width - ox + 'px';
        light.style.top = oy + 'px';
      };
      measure();
      const render = () => {
        const radians = (position.angle * Math.PI) / 180;
        const dx = -Math.cos(radians),
          dy = -Math.sin(radians);
        const half = position.reach * 0.13 + 3;
        const endX = ox + dx * position.reach,
          endY = oy + dy * position.reach;
        text.style.clipPath =
          position.reach < 12
            ? 'polygon(0px 0px,0px 0px,0px 0px)'
            : `polygon(${ox - dy * 3 - revealLeft}px ${oy + dx * 3 - revealTop}px,${endX - dy * half - revealLeft}px ${endY + dx * half - revealTop}px,${endX + dy * half - revealLeft}px ${endY - dx * half - revealTop}px,${ox + dy * 3 - revealLeft}px ${oy - dx * 3 - revealTop}px)`;
        light.style.width = position.reach + 'px';
        light.style.height = half * 2 + 'px';
        light.style.transform = `translateY(-50%) rotate(${position.angle}deg)`;
        light.style.opacity = position.reach > 12 ? '1' : '0';
        icon.style.rotate = position.angle + 'deg';
      };
      const angle = gsap.quickTo(position, 'angle', { duration: 0.12, ease: 'power3.out', onUpdate: render });
      const length = gsap.quickTo(position, 'reach', {
        duration: 0.12,
        ease: 'power3.out',
        onUpdate: render,
      });
      const hide = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        last = null;
        angle.tween.pause();
        length.tween.pause();
        position.reach = 0;
        render();
      };
      const update = () => {
        frame = 0;
        if (!last) return;
        const rect = field.getBoundingClientRect();
        const x = ((last.x - rect.left) * width) / Math.max(1, rect.width);
        const y = ((last.y - rect.top) * height) / Math.max(1, rect.height);
        // The pointer starts behind the lens. Give vertical movements a stable
        // forward axis without extending the light to text the user hasn't aimed at.
        const left = Math.max(32, ox - x),
          up = oy - y;
        angle(gsap.utils.clamp(-80, 80, (Math.atan2(up, left) * 180) / Math.PI));
        length(Math.min(1000, Math.hypot(left, up) + 12));
      };
      const move = (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
        last = { x: event.clientX, y: event.clientY };
        if (!frame) frame = requestAnimationFrame(update);
      };
      const leave = (event: PointerEvent) => {
        if (!event.relatedTarget) {
          last = null;
          hide();
        }
      };
      const resize = new ResizeObserver(() => {
        const changed = width !== field.offsetWidth || height !== field.offsetHeight;
        measure();
        if (changed) hide();
        else render();
      });
      resize.observe(field);
      render();
      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('pointerout', leave);
      window.addEventListener('blur', hide);
      window.addEventListener('scroll', hide, { passive: true });
      return () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerout', leave);
        window.removeEventListener('blur', hide);
        window.removeEventListener('scroll', hide);
        for (const property of ['width', 'height', 'right', 'top', 'transform', 'opacity'])
          light.style.removeProperty(property);
        text.style.removeProperty('clip-path');
        icon.style.removeProperty('rotate');
      };
    },
    { scope, dependencies: [active, revision], revertOnUpdate: true },
  );
}
