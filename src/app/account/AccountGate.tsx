'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ApiError } from '../../lib/api';
import { clearFormDrafts } from '../../lib/form-draft';
import type { Profile } from '../../shared/account';
import { useResource } from '../components/client';
import ResourceState from '../components/ResourceState';
import RefreshNotice from '../components/RefreshNotice';
import StatusCard from '../components/StatusCard';
import { usePathname } from 'next/navigation';

export function clearDrafts() {
  try {
    clearFormDrafts(sessionStorage);
  } catch {
    /* Storage may be disabled. */
  }
}
export default function AccountGate({
  children,
}: {
  children: (profile: Profile, reload: () => void, refreshing: boolean) => ReactNode;
}) {
  const { data, error, loading, reload } = useResource<Profile>('/api/account');
  const pathname = usePathname();
  if (error instanceof ApiError && error.status === 401)
    return (
      <StatusCard eyebrow="Tài khoản" title="Hồ sơ cá nhân">
        <p>Đăng nhập để cập nhật thông tin cá nhân và quản lý phiên đăng nhập.</p>
        <Link className="button" href={'/login?next=' + encodeURIComponent(pathname)}>
          Đăng nhập để tiếp tục
        </Link>
      </StatusCard>
    );
  if (!data)
    return (
      <div className="stack">
        <h1>Hồ sơ cá nhân</h1>
        <ResourceState
          loading={loading}
          title={loading ? 'Thông tin tài khoản' : 'Chưa tải được hồ sơ'}
          description="Kiểm tra kết nối rồi thử lại để xem thông tin tài khoản."
          error={error}
          onRetry={reload}
        />
      </div>
    );
  return (
    <>
      <RefreshNotice loading={loading} error={error} onRetry={reload} />
      {children(data, reload, loading)}
    </>
  );
}
