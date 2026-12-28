'use client';
import { useEffect, useState } from 'react';
import { get } from '../../lib/api.ts';
import type { AuthCapabilities } from '../../server/auth/service.ts';

export function useAuthCapabilities() {
  const [state, setState] = useState<AuthCapabilities & { ready: boolean; failed: boolean }>({
    ready: false,
    failed: false,
    emailVerification: true,
    emailLogin: false,
    passwordRecovery: false,
  });
  useEffect(() => {
    const abort = new AbortController();
    get<AuthCapabilities>('/api/auth/capabilities', { signal: abort.signal })
      .then((c) => {
        if (![c.emailVerification, c.emailLogin, c.passwordRecovery].every((v) => typeof v === 'boolean'))
          throw Error('Invalid capabilities');
        if (!abort.signal.aborted) setState({ ...c, ready: true, failed: false });
      })
      .catch(() => {
        if (!abort.signal.aborted) setState((s) => ({ ...s, ready: true, failed: true }));
      });
    return () => abort.abort();
  }, []);
  return state;
}
