'use client';

import { useRef } from 'react';
import TravelIcon from '../../components/TravelIcon.tsx';
import { usePageScroll } from '../../components/usePageScroll.ts';
import type { TripOverview } from '../../../lib/trip-ui.ts';

export default function RoomSections({ data }: { data: TripOverview }) {
  const scope = useRef<HTMLElement>(null);
  const scrollTo = usePageScroll(scope);
  const can = (action: string) => data.allowedActions.includes(action);
  const hasPlan = data.options.some((option) => option.id === data.trip.finalOptionId);
  const links: { id: string; label: string; icon: 'calendar' | 'check' | 'users' | 'compass' }[] = [];
  if (can('EDIT_AVAILABILITY')) links.push({ id: 'availability', label: 'Lịch của tôi', icon: 'calendar' });
  else if (hasPlan) links.push({ id: 'final-plan', label: 'Kế hoạch đã chốt', icon: 'check' });
  if (hasPlan) links.push({ id: 'itinerary', label: 'Lịch trình', icon: 'calendar' });
  if (data.options.length) links.push({ id: 'poll-options', label: 'Các phương án', icon: 'compass' });
  else if (can('OPEN_POLL')) links.push({ id: 'open-poll', label: 'Tạo phương án', icon: 'compass' });
  links.push({ id: 'trip-members', label: 'Thành viên', icon: 'users' });
  if (can('MANAGE_INVITE')) links.push({ id: 'trip-invite', label: 'Mời bạn', icon: 'users' });
  return (
    <nav ref={scope} className="room-section-links" aria-label="Đi nhanh trong kèo">
      {links.map((link) => (
        <a
          key={link.id}
          href={'#' + link.id}
          onClick={(event) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
              return;
            const target = document.getElementById(link.id);
            if (!target) return;
            event.preventDefault();
            scrollTo(target, target);
          }}
        >
          <TravelIcon name={link.icon} size={18} />
          {link.label}
          <span aria-hidden="true">↓</span>
        </a>
      ))}
    </nav>
  );
}
