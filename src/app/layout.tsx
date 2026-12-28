import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import TravelFooter from './components/TravelFooter.tsx';
import SiteNavigation from './components/SiteNavigation.tsx';
import PageEffects from './components/PageEffects.tsx';
import PageContent from './components/PageContent.tsx';
import MotionPreference from './components/MotionPreference.tsx';
import ConnectionStatus from './components/ConnectionStatus.tsx';
import WebVitals from './components/WebVitals.tsx';
import './globals.css';
import './discovery.css';
import './motion.css';
import './polish.css';
import './login/tide.css';
import './coastal.css';

export const metadata: Metadata = {
  title: 'Chốt Kèo',
  description: 'Chọn ngày, bình chọn điểm đến và xác nhận chuyến đi cùng nhóm bạn.',
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: '#ffffff',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <WebVitals />
        <MotionPreference>
          <a className="skip-link" href="#main-content">
            Đến nội dung chính
          </a>
          <SiteNavigation />
          <ConnectionStatus />
          <PageContent>{children}</PageContent>
          <TravelFooter />
          <PageEffects />
        </MotionPreference>
      </body>
    </html>
  );
}
