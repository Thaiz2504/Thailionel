'use client';

import Link from 'next/link';
import TideScene from './TideScene.tsx';
import TravelIcon from '../components/TravelIcon.tsx';
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { EmailDraft } from './EmailDraft.ts';
import { ApiError, get, post } from '../../lib/api.ts';
import EmailCodeForm from './EmailCodeForm.tsx';
import PasswordField from './PasswordField.tsx';
import { useAuthCapabilities } from './useAuthCapabilities.ts';

export default function LoginForm({
  next,
  registering,
  errorMessage,
}: {
  next: string;
  registering: boolean;
  errorMessage: string | null;
}) {
  const capabilities = useAuthCapabilities();
  const { email, setEmail } = useContext(EmailDraft)!;
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [checked, setChecked] = useState(false);
  const mismatch = registering && checked && password !== confirmation;
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [method, setMethod] = useState<'password' | 'email'>('password');
  const emailOnly = !registering && method === 'email';
  const [error, setError] = useState(errorMessage ?? '');
  const [existing, setExisting] = useState(false);
  const creating = registering && !existing;
  const submitting = useRef(false);
  const loginHref = { pathname: '/login', query: { next } };
  const registerHref = { pathname: '/login', query: { next, mode: 'register' } };

  useEffect(() => {
    const controller = new AbortController();
    get('/api/trips', { signal: controller.signal }).then(
      () => {
        if (!controller.signal.aborted) window.location.replace(next);
      },
      () => {},
    );
    return () => controller.abort();
  }, [next]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!capabilities.ready || capabilities.failed) return;
    if (submitting.current) return;
    if (creating && password !== confirmation) {
      setChecked(true);
      setError('');
      document.getElementById('confirm-password')?.focus();
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      if (emailOnly) {
        await post('/api/auth/email-link', { email: email.trim(), next });
        setSent(true);
        return;
      }
      const result = await post<{ redirectTo?: string; sent?: boolean }>(
        creating ? '/api/auth/register' : '/api/auth/login',
        { email: email.trim(), password, next },
      );
      if (result.redirectTo) {
        window.location.replace(result.redirectTo);
        return;
      }
      setPassword('');
      setConfirmation('');
      setSent(true);
    } catch (err) {
      if (creating && err instanceof ApiError && err.details?.reason === 'ACCOUNT_EXISTS') {
        setExisting(true);
        setPassword('');
        setConfirmation('');
        setChecked(false);
        requestAnimationFrame(() => document.getElementById('password')?.focus());
      }
      setError(err instanceof ApiError ? err.message : 'Không kết nối được. Hãy thử lại.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <TideScene backdrop />
      <div className="auth-card auth-with-lamp">
        <Link className="tide-close" href="/" aria-label="Đóng và về trang chủ">
          <TravelIcon name="close" size={20} />
        </Link>
        <aside className="auth-intro">
          <TideScene />
          <div className="auth-intro-copy">
            <p className="auth-intro-title">Hẹn nhau đi biển.</p>
            <p>Chọn ngày rảnh, tìm điểm đến và chốt chuyến đi cùng bạn bè.</p>
          </div>
        </aside>
        <section className="auth-main" aria-labelledby="auth-title">
          <h1 id="auth-title">{sent ? 'Xác nhận email' : creating ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>
          {(sent || emailOnly) && (
            <p className="auth-description">
              {sent
                ? registering
                  ? 'Kiểm tra hộp thư để hoàn tất đăng ký.'
                  : 'Mở liên kết hoặc nhập mã trong email để đăng nhập.'
                : 'Nhận mã qua email. Email mới sẽ được tạo tài khoản khi xác nhận.'}
            </p>
          )}
          {sent ? (
            <div className="auth-mail">
              <div className="notice" role="status">
                <p>
                  {registering
                    ? 'Nếu email có thể đăng ký, bạn sẽ nhận được thư xác nhận tại '
                    : 'Kiểm tra thư mới nhất tại '}
                  <strong>{email.trim()}</strong>. Mở liên kết hoặc nhập mã trong email.
                </p>
                <p className="small">
                  Kiểm tra cả thư mục thư rác. Nếu đã có tài khoản, bạn cũng có thể dùng mật khẩu.
                </p>
              </div>
              <EmailCodeForm
                email={email.trim()}
                next={next}
                onEdit={() => {
                  setSent(false);
                  setError('');
                }}
              />
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit} aria-busy={busy}>
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="ban@example.com"
                required
                maxLength={254}
                value={email}
                readOnly={busy}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError('');
                  if (existing) {
                    setExisting(false);
                    setPassword('');
                  }
                }}
              />
              {!emailOnly && (
                <PasswordField
                  id="password"
                  label="Mật khẩu"
                  value={password}
                  onChange={setPassword}
                  disabled={busy}
                  fresh={creating}
                />
              )}
              {creating && (
                <>
                  <PasswordField
                    id="confirm-password"
                    label="Nhập lại mật khẩu"
                    value={confirmation}
                    onChange={setConfirmation}
                    disabled={busy}
                    fresh
                    invalid={mismatch}
                    onBlur={() => {
                      if (confirmation) setChecked(true);
                    }}
                  />
                  <p id="password-match" role="status" className="password-match" data-invalid={mismatch}>
                    {mismatch
                      ? 'Mật khẩu nhập lại chưa khớp.'
                      : confirmation && confirmation === password
                        ? 'Mật khẩu trùng khớp.'
                        : ''}
                  </p>
                </>
              )}
              {!creating && !emailOnly && (
                <p className="auth-forgot">
                  <Link href={{ pathname: '/login', query: { mode: 'forgot', next } }}>Quên mật khẩu?</Link>
                </p>
              )}
              {!capabilities.ready && <p role="status">Đang chuẩn bị đăng nhập…</p>}
              {capabilities.failed && (
                <p className="notice error" role="alert">
                  Chưa tải được phương thức đăng nhập. Bạn hãy tải lại trang.
                </p>
              )}
              {error && (
                <p className="notice error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="auth-submit"
                type="submit"
                disabled={busy || !capabilities.ready || capabilities.failed}
              >
                {busy ? 'Đang xử lý…' : creating ? 'Đăng ký' : emailOnly ? 'Gửi mã email' : 'Đăng nhập'}{' '}
                <TravelIcon name="arrow" size={18} style={{ transform: 'rotate(45deg)' }} />
              </button>
            </form>
          )}
          {!registering && capabilities.emailLogin && (
            <button
              type="button"
              className="secondary auth-method-switch"
              disabled={busy}
              onClick={() => {
                setMethod(emailOnly ? 'password' : 'email');
                setSent(false);
                setPassword('');
                setConfirmation('');
                setError('');
              }}
            >
              {emailOnly ? 'Dùng mật khẩu' : 'Dùng mã email'}
            </button>
          )}
          {existing ? (
            <p className="auth-switch">
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setExisting(false);
                  setEmail('');
                  setPassword('');
                  setError('');
                  document.getElementById('email')?.focus();
                }}
              >
                Đăng ký bằng email khác
              </button>
            </p>
          ) : (
            <p className="auth-switch">
              {registering ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
              <Link href={registering ? loginHref : registerHref}>
                {registering ? 'Đăng nhập' : 'Đăng ký ngay'}
              </Link>
            </p>
          )}
        </section>
      </div>
    </>
  );
}
