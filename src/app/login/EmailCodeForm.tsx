'use client';

import { useRef, useState, type FormEvent } from 'react';
import { post } from '../../lib/api.ts';
import { Notice } from '../components/client.tsx';

export default function EmailCodeForm({
  email,
  next,
  onEdit,
  editLabel = 'Sửa email hoặc gửi lại',
}: {
  email: string;
  next: string;
  onEdit: () => void;
  editLabel?: string;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !/^\d{6,10}$/.test(code)) return;
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const { redirectTo } = await post<{ redirectTo: string }>('/api/auth/email-verify', {
        email,
        code,
        next,
      });
      window.location.replace(redirectTo);
    } catch (err) {
      setError(err);
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={verify} className="auth-form" aria-busy={busy}>
      <label htmlFor="email-code">Mã xác nhận trong email</label>
      <input
        id="email-code"
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6,10}"
        maxLength={10}
        required
        value={code}
        readOnly={busy}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
      />
      <button type="submit" className="auth-submit" disabled={busy || code.length < 6}>
        {busy ? 'Đang xác nhận…' : 'Xác nhận bằng mã'}
      </button>
      <Notice error={error} />
      <button type="button" className="secondary" disabled={busy} onClick={onEdit}>
        {editLabel}
      </button>
    </form>
  );
}
