'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, post } from '../../lib/api.ts';
import PasswordField from './PasswordField.tsx';

export default function CodePasswordReset({
  email,
  next,
  onEdit,
}: {
  email: string;
  next: string;
  onEdit: () => void;
}) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [wait, setWait] = useState(60);
  const lock = useRef(false);
  const deadline = useRef(Date.now() + 60_000);
  useEffect(() => {
    document.getElementById('recovery-code')?.focus();
    const timer = setInterval(
      () => setWait(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    if (password !== confirmation) {
      setError('Mật khẩu nhập lại chưa khớp.');
      document.getElementById('confirm-password')?.focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await post('/api/auth/password-reset-code', { email, code, password, next });
      setCode('');
      setPassword('');
      setConfirmation('');
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không kết nối được. Hãy thử lại.');
      if (err instanceof ApiError && err.code === 'ERR_RECOVERY_INVALID')
        document.getElementById('recovery-code')?.focus();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function resend() {
    if (lock.current || Date.now() < deadline.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await post('/api/auth/password-recovery', { email, next });
      setCode('');
      setNotice('Nếu email này có tài khoản, mã đã được gửi lại. Hãy dùng mã trong email mới nhất.');
      deadline.current = Date.now() + 60_000;
      setWait(60);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Chưa gửi lại được mã. Hãy thử lại.');
      if (err instanceof ApiError && err.retryAfterSec) {
        deadline.current = Date.now() + err.retryAfterSec * 1000;
        setWait(err.retryAfterSec);
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (done)
    return (
      <div className="auth-reset-success" role="status">
        <p>Mật khẩu đã được đặt lại. Hãy đăng nhập bằng mật khẩu mới.</p>
        <Link className="button auth-submit" href={{ pathname: '/login', query: { next } }}>
          Đăng nhập ngay
        </Link>
      </div>
    );
  return (
    <>
      <p className="notice" role="status">
        Nếu <strong>{email}</strong> có tài khoản, bạn sẽ nhận được mã gồm 6 số. Mã có hiệu lực 10 phút. Hãy
        kiểm tra cả thư mục thư rác.
      </p>
      <form className="auth-form" onSubmit={submit} aria-busy={busy}>
        <label htmlFor="recovery-code">Mã xác nhận</label>
        <input
          id="recovery-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          minLength={6}
          maxLength={6}
          required
          value={code}
          readOnly={busy}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          aria-describedby="recovery-code-hint"
          placeholder="000000"
        />
        <p className="auth-hint" id="recovery-code-hint">
          Dùng mã trong email mới nhất. Không chia sẻ mã với người khác.
        </p>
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
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        <button className="auth-submit" type="submit" disabled={busy}>
          {busy ? 'Đang xử lý…' : 'Lưu mật khẩu mới'}
        </button>
      </form>
      <div className="auth-code-actions">
        <button type="button" className="secondary" disabled={busy || wait > 0} onClick={resend}>
          {wait > 0 ? `Gửi lại sau ${wait}s` : 'Gửi lại mã'}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onEdit}>
          Đổi email
        </button>
      </div>
    </>
  );
}
