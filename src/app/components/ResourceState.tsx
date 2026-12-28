'use client';

import { useId } from 'react';
import { Notice } from './client.tsx';
import TravelIcon from './TravelIcon.tsx';
import styles from './ResourceState.module.css';

export default function ResourceState({
  loading,
  title,
  description,
  error,
  onRetry,
}: {
  loading: boolean;
  title: string;
  description: string;
  error?: unknown;
  onRetry?: () => void;
}) {
  const id = useId();
  return (
    <section className={styles.state} aria-labelledby={id}>
      <div className={styles.heading}>
        <span className={styles.icon} aria-hidden="true">
          <TravelIcon name={loading ? 'compass' : 'warning'} size={24} />
        </span>
        <div>
          <h2 id={id}>{title}</h2>
          <p className={loading ? 'loading-line' : undefined} role={loading ? 'status' : undefined}>
            {loading ? 'Đang tải dữ liệu…' : description}
          </p>
        </div>
      </div>
      {loading ? (
        <div className={styles.skeleton} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ) : (
        <div className={styles.recovery}>
          <Notice error={error} />
          {onRetry && (
            <button type="button" className="secondary" onClick={onRetry}>
              <TravelIcon name="refresh" size={18} /> Thử lại
            </button>
          )}
        </div>
      )}
    </section>
  );
}
