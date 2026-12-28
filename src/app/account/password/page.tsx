'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import AccountGate, { clearDrafts } from '../AccountGate';
import PasswordField from '../../login/PasswordField';
import { Notice } from '../../components/client';
import { post } from '../../../lib/api';

function Change({ email, mail }: { email: string; mail: boolean }) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<unknown>();
  const [done, setDone] = useState(false);
  const samePassword = Boolean(password && current === password);
  const mismatch = Boolean(repeat && repeat !== password);
  if (done)
    return (
      <section className="panel">
        <h1>Đã đổi mật khẩu</h1>
        <p>Tất cả các phiên đã đăng xuất.</p>
        <a className="button" href="/login?next=%2Faccount">
          Đăng nhập lại
        </a>
      </section>
    );
  return (
    <section className="auth-card account-password">
      <div className="auth-main">
        <Link className="account-back" href="/account">
          ← Hồ sơ cá nhân
        </Link>
        <h1>Đổi mật khẩu</h1>
        <p>Bạn sẽ cần đăng nhập lại trên tất cả thiết bị.</p>
        <form
          className="auth-form"
          aria-busy={busy}
          onSubmit={async (e) => {
            e.preventDefault();
            if (submitting.current || busy || password !== repeat || password === current) return;
            submitting.current = true;
            setBusy(true);
            setError(undefined);
            try {
              await post('/api/account/password', { current, password });
              clearDrafts();
              setCurrent('');
              setPassword('');
              setRepeat('');
              setDone(true);
            } catch (err) {
              setError(err);
            } finally {
              submitting.current = false;
              setBusy(false);
            }
          }}
        >
          <input hidden readOnly value={email} autoComplete="username" />
          <PasswordField
            id="old-pass"
            label="Mật khẩu hiện tại"
            value={current}
            onChange={setCurrent}
            disabled={busy}
          />
          <PasswordField
            id="new-pass"
            label="Mật khẩu mới"
            value={password}
            onChange={setPassword}
            fresh
            disabled={busy}
            invalid={samePassword || undefined}
            describedBy={samePassword ? 'account-password-error' : undefined}
          />
          <PasswordField
            id="repeat-pass"
            label="Nhập lại mật khẩu mới"
            value={repeat}
            onChange={setRepeat}
            fresh
            disabled={busy}
            invalid={mismatch || undefined}
            describedBy={mismatch ? 'account-password-error' : undefined}
          />
          {samePassword ? (
            <p id="account-password-error" role="alert">
              Hãy chọn mật khẩu khác mật khẩu hiện tại.
            </p>
          ) : mismatch ? (
            <p id="account-password-error" role="alert">
              Mật khẩu nhập lại chưa khớp.
            </p>
          ) : (
            <Notice error={error} />
          )}
          <button type="submit" disabled={busy || password !== repeat || password === current}>
            {busy ? 'Đang đổi…' : 'Đổi mật khẩu'}
          </button>
          {mail && <Link href="/login?mode=forgot&next=%2Faccount">Quên mật khẩu?</Link>}
        </form>
      </div>
    </section>
  );
}
export default function Page() {
  return (
    <AccountGate>
      {(profile) => <Change key={profile.email} email={profile.email} mail={profile.mail} />}
    </AccountGate>
  );
}
