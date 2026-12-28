'use client';

import { useEffect, useRef, useState } from 'react';
import { useLampMotion } from './useLampMotion.ts';
import { useMotionPreference } from '../components/MotionPreference.tsx';

export default function PasswordField({
  id,
  label,
  value,
  onChange,
  disabled,
  fresh = false,
  invalid,
  onBlur,
  describedBy,
}: {
  invalid?: boolean;
  describedBy?: string;
  onBlur?: () => void;
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  fresh?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [directReveal, setDirectReveal] = useState(false);
  const { ready, paused } = useMotionPreference();
  const revealed = visible && !disabled;
  // Choose by the activation event, not viewport size or network speed.
  const fullReveal = revealed && (directReveal || paused || !ready);
  const spotlight = revealed && !fullReveal;
  const scope = useRef<HTMLDivElement>(null);
  const lamp = useRef<HTMLButtonElement>(null);
  const beam = useRef<HTMLSpanElement>(null);
  const clearText = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const touchActivation = useRef(false);
  useLampMotion(scope, lamp, beam, clearText, spotlight, id);
  const syncText = () => {
    if (clearText.current && input.current) {
      const text = clearText.current.firstElementChild as HTMLElement | null;
      if (text) text.style.transform = `translateX(${-input.current.scrollLeft}px)`;
    }
  };
  useEffect(syncText, [value, spotlight]);
  useEffect(() => {
    if (disabled) setVisible(false);
  }, [disabled]);
  useEffect(() => {
    if (!visible) return;
    const hide = () => {
      if (document.hidden) setVisible(false);
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [visible]);
  const toggleLabel = (revealed ? 'Tắt đèn, ẩn ' : 'Bật đèn, xem ') + label.toLowerCase();
  return (
    <div
      className="password-group"
      ref={scope}
      data-lamp={revealed ? 'on' : 'off'}
      data-reveal-mode={fullReveal ? 'full' : spotlight ? 'spotlight' : 'masked'}
    >
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          ref={input}
          id={id}
          name={id}
          type={fullReveal ? 'text' : 'password'}
          autoComplete={fresh ? 'new-password' : 'current-password'}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          minLength={fresh ? 8 : 1}
          maxLength={128}
          value={value}
          readOnly={disabled}
          onChange={(event) => onChange(event.target.value)}
          onScroll={syncText}
          onSelect={syncText}
          onBlur={onBlur}
          aria-invalid={invalid}
          aria-describedby={describedBy ?? (invalid ? 'password-match' : id + '-hint')}
        />
        {spotlight && (
          <span className="password-reveal" ref={clearText} aria-hidden="true">
            <span>{value}</span>
          </span>
        )}
        <span className="auth-beam" ref={beam} aria-hidden="true" />
        <button
          type="button"
          ref={lamp}
          className="auth-lamp password-toggle"
          disabled={disabled}
          aria-controls={id}
          aria-pressed={revealed}
          aria-label={toggleLabel}
          title={toggleLabel}
          onPointerDown={(event) => {
            touchActivation.current = event.pointerType === 'touch';
          }}
          onClick={(event) => {
            setDirectReveal(event.detail === 0 || touchActivation.current);
            touchActivation.current = false;
            setVisible(!visible);
          }}
        >
          <svg className="auth-lamp-icon" viewBox="0 0 28 18" fill="none" aria-hidden="true">
            <path d="M3 3h7v12H3z" fill="currentColor" />
            <path d="m10 5 14-2v12l-14-2V5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M19 4v10" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </div>
      <p className="auth-hint" id={id + '-hint'}>
        {fresh ? 'Từ 8 đến 128 ký tự. ' : ''}
        {paused ? (
          'Bật đèn để xem hoặc ẩn mật khẩu.'
        ) : (
          <>
            <span className="hint-mouse">Bật đèn rồi rê chuột để soi.</span>
            <span className="hint-touch">Chạm đèn để xem hoặc ẩn mật khẩu.</span>
          </>
        )}
      </p>
    </div>
  );
}
