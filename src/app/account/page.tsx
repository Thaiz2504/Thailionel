'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { post, put } from '../../lib/api';
import { avatars, type Profile } from '../../shared/account';
import { Notice } from '../components/client';
import EmailCodeForm from '../login/EmailCodeForm';
import AccountGate, { clearDrafts } from './AccountGate';
import TravelIcon from '../components/TravelIcon';
import { reconcileProfileDraft } from '../../lib/profile-draft';

const labels = ['Bờ biển', 'Vịnh xanh', 'Phố cổ', 'Rừng cây'];
const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'short',
});
type Target = { scope: 'all' | 'others' } | { scope: 'one'; id: string; device: string };
function ProfileView({
  profile,
  reload,
  refreshing,
}: {
  profile: Profile;
  reload: () => void;
  refreshing: boolean;
}) {
  const [name, setName] = useState(profile.name);
  const [image, setImage] = useState(profile.image);
  const [saved, setSaved] = useState(profile);
  const [received, setReceived] = useState(profile);
  const [busy, setBusy] = useState('');
  const submitting = useRef(false);
  const [sent, setSent] = useState(false);
  const [target, setTarget] = useState<Target>();
  const [feedback, setFeedback] = useState<{ area: string; error?: unknown; message?: string }>();
  if (received !== profile) {
    const draft = reconcileProfileDraft(saved, { name, image }, profile);
    setReceived(profile);
    setSaved(profile);
    setName(draft.name);
    setImage(draft.image);
  }
  const initial = Array.from(name.trim() || profile.email)[0]?.toUpperCase();
  async function run(area: string, task: () => Promise<string>) {
    if (submitting.current || busy) return;
    submitting.current = true;
    setBusy(area);
    setFeedback(undefined);
    try {
      setFeedback({ area, message: await task() });
    } catch (error) {
      setFeedback({ area, error });
    } finally {
      submitting.current = false;
      setBusy('');
    }
  }
  function notice(area: string) {
    return feedback?.area === area ? <Notice error={feedback.error} message={feedback.message} /> : null;
  }
  return (
    <div className="account-home">
      <Link href="/trips" className="account-back">
        ← Kèo của tôi
      </Link>
      <div className="account-heading">
        <h1>
          Hồ sơ cá nhân<span className="title-dot">.</span>
        </h1>
        <button
          type="button"
          className="secondary account-refresh"
          disabled={refreshing || Boolean(busy)}
          aria-busy={refreshing}
          onClick={reload}
        >
          <TravelIcon name="refresh" size={18} /> Cập nhật hồ sơ
        </button>
      </div>
      <div className="account-grid">
        <aside className="panel account-id">
          <Image className="account-cover" src={avatars[1]} width={640} height={260} alt="" priority />
          <div className="account-summary">
            <div className="account-avatar">
              {image ? <Image src={image} width={100} height={100} alt="" /> : initial}
            </div>
            <h2>{saved.name}</h2>
            <p>{profile.email}</p>
            <strong className="account-status">
              {profile.verified ? 'Đã xác minh email' : 'Email chưa xác minh'}
            </strong>
            {!profile.verified &&
              (profile.mail ? (
                sent ? (
                  <EmailCodeForm
                    email={profile.email}
                    next="/account"
                    editLabel="Quay lại"
                    onEdit={() => setSent(false)}
                  />
                ) : (
                  <button
                    className="secondary"
                    disabled={!!busy}
                    onClick={() =>
                      run('email', async () => {
                        await post('/api/account/verify', {});
                        setSent(true);
                        return 'Đã gửi mã xác minh.';
                      })
                    }
                  >
                    Gửi mã xác minh
                  </button>
                )
              ) : (
                <p>Gửi mã qua email hiện chưa khả dụng.</p>
              ))}
            {notice('email')}
          </div>
        </aside>
        <div className="account-details">
          <form
            className="panel account-edit"
            aria-busy={busy === 'edit'}
            onSubmit={(e) => {
              e.preventDefault();
              void run('edit', async () => {
                const update = { name: name.trim(), image };
                await put('/api/account', update);
                setSaved({ ...saved, ...update });
                setName(update.name);
                return 'Đã lưu hồ sơ.';
              });
            }}
          >
            <h2>Thông tin cá nhân</h2>
            <label htmlFor="profile-name">Tên hiển thị</label>
            <input
              id="profile-name"
              value={name}
              required
              maxLength={40}
              autoComplete="nickname"
              disabled={!!busy}
              onChange={(e) => {
                setName(e.target.value);
                setFeedback(undefined);
              }}
            />
            <fieldset disabled={!!busy}>
              <legend>Ảnh đại diện</legend>
              <div className="account-options">
                {[null, ...avatars].map((src, i) => (
                  <button
                    key={src || 'default'}
                    type="button"
                    aria-label={labels[i - 1] || `Dùng chữ cái đầu ${initial ?? ''}`.trim()}
                    aria-pressed={image === src}
                    onClick={() => {
                      setImage(src);
                      setFeedback(undefined);
                    }}
                  >
                    {src ? <Image src={src} width={72} height={72} alt="" /> : initial}
                  </button>
                ))}
              </div>
            </fieldset>
            {notice('edit')}
            <button
              id="save-profile"
              disabled={!!busy || !name.trim() || (name.trim() === saved.name && image === saved.image)}
            >
              {busy === 'edit' ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </form>
          <section className="panel account-security">
            <div className="account-row">
              <h2>Bảo mật</h2>
              <Link href="/account/password" className="button secondary">
                Đổi mật khẩu
              </Link>
            </div>
            <h3>Phiên đăng nhập ({profile.sessions.length})</h3>
            {profile.sessions.map((s) => (
              <div key={s.id} className="account-row account-device">
                <div>
                  <strong>{s.device}</strong>
                  <p>Đăng nhập lúc {date.format(new Date(s.created))} (GMT+7)</p>
                </div>
                {s.current ? (
                  <strong className="account-status">Phiên này</strong>
                ) : (
                  <button
                    disabled={!!busy}
                    className="secondary"
                    onClick={() => setTarget({ scope: 'one', id: s.id, device: s.device })}
                  >
                    Đăng xuất
                  </button>
                )}
              </div>
            ))}
            {notice('sessions')}
            {target ? (
              <div className="account-confirm">
                <p>
                  Đăng xuất{' '}
                  {target.scope === 'one'
                    ? 'khỏi ' + target.device
                    : target.scope === 'others'
                      ? 'các phiên khác'
                      : 'tất cả phiên, kể cả phiên này'}
                  ?
                </p>
                <div className="account-actions">
                  <button
                    autoFocus
                    className="secondary"
                    disabled={!!busy}
                    onClick={() => setTarget(undefined)}
                  >
                    Hủy
                  </button>
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      run('sessions', async () => {
                        await post(
                          '/api/account/sessions',
                          target.scope === 'one' ? { scope: 'one', id: target.id } : target,
                        );
                        if (target.scope === 'all') {
                          clearDrafts();
                          location.replace('/login');
                          return 'Đã đăng xuất.';
                        }
                        setTarget(undefined);
                        reload();
                        return 'Đã đăng xuất thành công.';
                      })
                    }
                  >
                    Xác nhận
                  </button>
                </div>
              </div>
            ) : (
              <div className="account-actions">
                {profile.sessions.length > 1 && (
                  <button
                    disabled={!!busy}
                    className="secondary"
                    onClick={() => setTarget({ scope: 'others' })}
                  >
                    Đăng xuất các phiên khác
                  </button>
                )}
                <button disabled={!!busy} className="secondary" onClick={() => setTarget({ scope: 'all' })}>
                  Đăng xuất tất cả
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
export default function Page() {
  return (
    <AccountGate>
      {(profile, reload, refreshing) => (
        <ProfileView key={profile.email} profile={profile} reload={reload} refreshing={refreshing} />
      )}
    </AccountGate>
  );
}
