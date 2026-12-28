'use client';

import { createContext } from 'react';

// Only the email survives switching modes. Passwords stay in the keyed form.
export const EmailDraft = createContext<{ email: string; setEmail: (value: string) => void } | null>(null);
