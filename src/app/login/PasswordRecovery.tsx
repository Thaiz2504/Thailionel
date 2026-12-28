'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, post } from '../../lib/api.ts';
import PasswordField from './PasswordField.tsx';
import { useAuthCapabilities } from './useAuthCapabilities.ts';
import CodePasswordReset from './CodePasswordReset.tsx';
import StatusCard from '../components/StatusCard.tsx';

export default function PasswordRecovery({ next, reset }: { next: string; reset: boolean }) {
  const capabilities = useAuthCapabilities();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [codeMode, setCodeMode] = useState(false);
  const [token, setToken] = useState<string | null>();
  const [verified, setVerified] = useState(false);
  const [directReset, setDirectReset] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  useEffect(() => {
    if (!reset) return;
    function readLink() {
      const query = new URLSearchParams(window.location.search);
      const providerToken = query.get('token');
      if (providerToken) {
        query.delete('token');
        window.history.replaceState(window.history.state, '', window.location.pathname + '?' + query);
        setToken(providerToken.length <= 500 ? providerToken : null);
        setDirectReset(true);
        setVerified(providerToken.length <= 500);
        return;
      }
      if (!window.location.hash) {
        setToken((current) => current ?? null);
        return;
      }
      const value = new URLSearchParams(window.location.hash.slice(1)).get('token_hash');
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
      setToken(value && value.length <= 500 ? value : null);
      setVerified(false);
      setPassword('');
      setConfirmation('');
      setError('');
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, [reset]);
  useEffect(() => {
    if (verified) document.getElementById('new-password')?.focus();
  }, [verified]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (verified && password !== confirmation) {
      setError('Mật khẩu nhập lại chưa khớp.');
      document.getElementById('confirm-password')?.focus();
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      if (!reset) {
        const result = await post<{ method?: string }>('/api/auth/password-recovery', {
          email: email.trim(),
          next,
        });
        setCodeMode(result.method === 'code');
        setSent(true);
      } else if (!verified && token) {
        await post('/api/auth/recovery-verify', { tokenHash: token });
        setToken(null);
        setVerified(true);
      } else if (verified) {
        const result = await post<{ redirectTo: string }>(
          directReset ? '/api/auth/password-reset-token' : '/api/auth/password-update',
          directReset ? { token, password, next } : { password, next },
        );
        setPassword('');
        setConfirmation('');
        window.location.replace(result.redirectTo);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ERR_AUTH_LINK') setToken(null);
      setError(err instanceof ApiError ? err.message : 'Không kết nối được. Hãy thử lại.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!capabilities.ready)
    return (
      <div className="auth-card">
        <section className="auth-main">
          <p role="status" className="loading-line">
            Đang chuẩn bị…
          </p>
        </section>
      </div>
    );
  if (capabilities.failed || !capabilities.passwordRecovery)
    return (
      <StatusCard eyebrow="Tài khoản của bạn" title="Khôi phục mật khẩu">
        <p>Khôi phục qua email hiện chưa khả dụng. Vui lòng thử lại sau.</p>
        <div className="status-actions">
          <Link className="button" href={{ pathname: '/login', query: { next } }}>
            Về đăng nhập
          </Link>
        </div>
      </StatusCard>
    );
  if (sent && codeMode)
    return (
      <div className="auth-card auth-code-recovery">
        <section className="auth-main" aria-labelledby="recovery-title">
          <h1 id="recovery-title">Đặt mật khẩu mới</h1>
          <p className="auth-description">Nhập mã được gửi đến email và chọn mật khẩu mới.</p>
          <CodePasswordReset
            email={email.trim()}
            next={next}
            onEdit={() => {
              setSent(false);
              setError('');
            }}
          />
          <p className="auth-switch">
            <Link href={{ pathname: '/login', query: { next } }}>Quay lại đăng nhập</Link>
          </p>
        </section>
      </div>
    );
  return (
    <div className="auth-card">
      <section className="auth-main" aria-labelledby="recovery-title">
        <h1 id="recovery-title">{reset ? 'Đặt mật khẩu mới' : 'Quên mật khẩu'}</h1>
        <p className="auth-description">
          {reset
            ? 'Xác nhận liên kết rồi chọn mật khẩu mới cho tài khoản của bạn.'
            : 'Nhập email đã đăng ký để nhận hướng dẫn đặt lại mật khẩu.'}
        </p>
        {sent ? (
          <div className="notice" role="status">
            Nếu email này có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu. Hãy kiểm tra cả thư mục
            thư rác.
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit} aria-busy={busy}>
            {!reset && (
              <>
                <label htmlFor="email">Email tài khoản</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  required
                  maxLength={254}
                  value={email}
                  readOnly={busy}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="ban@example.com"
                />
              </>
            )}
            {reset && verified && (
              <>
                <PasswordField
                  id="new-password"
                  label="Mật khẩu mới"
                  value={password}
                  onChange={setPassword}
                  disabled={busy}
                  fresh
                />
                <PasswordField
                  id="confirm-password"
                  label="Nhập lại mật khẩu"
                  value={confirmation}
                  onChange={setConfirmation}
                  disabled={busy}
                  fresh
                />
              </>
            )}
            {reset && token === undefined && (
              <p role="status" className="loading-line">
                Đang đọc liên kết…
              </p>
            )}
            {reset && !verified && token === null && (
              <p className="notice warning">
                Liên kết chưa có hoặc đã được sử dụng. Hãy mở email mới nhất hoặc yêu cầu liên kết mới.
              </p>
            )}
            {error && (
              <p className="notice error" role="alert">
                {error}
              </p>
            )}
            {(!reset || verified || token) && (
              <button className="auth-submit" type="submit" disabled={busy}>
                {busy
                  ? 'Đang xử lý…'
                  : !reset
                    ? 'Gửi yêu cầu đặt lại'
                    : verified
                      ? 'Lưu mật khẩu mới'
                      : 'Xác nhận liên kết'}
              </button>
            )}
          </form>
        )}
        {sent && (
          <button
            type="button"
            className="secondary auth-retry"
            onClick={() => {
              setSent(false);
              setError('');
            }}
          >
            Nhập email khác hoặc gửi lại
          </button>
        )}
        {reset && (
          <p className="auth-switch">
            <Link href={{ pathname: '/login', query: { mode: 'forgot', next } }}>Yêu cầu liên kết mới</Link>
          </p>
        )}
        <p className="auth-switch">
          <Link href={{ pathname: '/login', query: { next } }}>Quay lại đăng nhập</Link>
        </p>
      </section>
    </div>
  );
}
