'use client';

import type { RefObject } from 'react';
import { useListMotion } from './useListMotion.ts';

export function useIdeaGridMotion(scope: RefObject<HTMLElement | null>, revision: string) {
  return useListMotion(scope, revision, '.idea-card');
}
