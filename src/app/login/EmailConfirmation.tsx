'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, post } from '../../lib/api.ts';
import { Notice } from '../components/client.tsx';

export default function EmailConfirmation({ next }: { next: string }) {
  const [token, setToken] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);

  useEffect(() => {
    function readLink() {
      const { hash, pathname, search } = window.location;
      if (!hash) {
        setToken((current) => current ?? null);
        return;
      }
      window.history.replaceState(window.history.state, '', pathname + search);
      const value = new URLSearchParams(hash.slice(1)).get('token_hash');
      setToken(value && value.length <= 500 ? value : null);
      setError(undefined);
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const { redirectTo } = await post<{ redirectTo: string }>('/api/auth/email-verify', {
        tokenHash: token,
        next,
      });
      window.location.replace(redirectTo);
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.code === 'ERR_AUTH_LINK') setToken(null);
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="auth-card auth-confirmation" aria-labelledby="confirm-title">
      <div className="confirmation-photo" aria-hidden="true">
        <Image src="/images/escape-coast.jpg" alt="" fill sizes="(max-width: 768px) 90vw, 576px" />
      </div>
      <div className="auth-main">
        <p className="eyebrow">Tài khoản Chốt Kèo</p>
        <h1 id="confirm-title">Xác nhận email</h1>
        {token === undefined && (
          <p role="status" className="loading-line">
            Đang đọc liên kết…
          </p>
        )}
        {token === null && !error && (
          <p className="notice">Hãy mở lại liên kết trong email hoặc yêu cầu email mới.</p>
        )}
        {token && (
          <form onSubmit={confirm} aria-busy={busy}>
            <p>Bấm xác nhận để đăng nhập Chốt Kèo trên trình duyệt này.</p>
            <button className="auth-submit" type="submit" disabled={busy}>
              {busy ? 'Đang xác nhận…' : 'Xác nhận đăng nhập'}
            </button>
          </form>
        )}
        <Notice error={error} />
        {!busy && (
          <p className="auth-switch">
            <Link className="button secondary" href={{ pathname: '/login', query: { next } }}>
              Quay lại đăng nhập
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
