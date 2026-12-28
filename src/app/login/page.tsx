import type { Metadata } from 'next';
import { safeNextPath } from '../../server/auth/safeNext.ts';
import EmailConfirmation from './EmailConfirmation.tsx';
import LoginForm from './LoginForm.tsx';
import PasswordRecovery from './PasswordRecovery.tsx';

export const metadata: Metadata = {
  title: 'Tài khoản | Chốt Kèo',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { error, next, mode, confirm } = await searchParams;
  const destination = safeNextPath(typeof next === 'string' ? next : undefined, '/trips');
  if (confirm === 'email') return <EmailConfirmation next={destination} />;
  if (mode === 'forgot' || mode === 'reset')
    return <PasswordRecovery key={mode + destination} next={destination} reset={mode === 'reset'} />;
  const registering = mode === 'register';
  const errorMessage =
    error === 'ERR_AUTH_LINK'
      ? 'Liên kết không hợp lệ, đã hết hạn hoặc đã được dùng. Hãy yêu cầu email mới.'
      : error === 'ERR_INTERNAL'
        ? 'Hệ thống đang gặp sự cố khi đăng nhập. Hãy thử lại sau ít phút.'
        : null;

  return (
    <LoginForm
      key={JSON.stringify([registering, destination])}
      next={destination}
      registering={registering}
      errorMessage={errorMessage}
    />
  );
}
