'use client';

import { useState, type ReactNode } from 'react';
import { EmailDraft } from './EmailDraft.ts';

export default function AccountLayout({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState('');
  return <EmailDraft.Provider value={{ email, setEmail }}>{children}</EmailDraft.Provider>;
}
