import HomeDiscovery from './components/HomeDiscovery.tsx';
import { publicSiteOrigin } from '../lib/site.ts';

const title = 'Chốt Kèo · Lên lịch du lịch cùng hội bạn';
const description = 'Chọn ngày rảnh, bình chọn điểm đến, sắp xếp lịch trình và chia chi phí cùng nhóm.';
const publicOrigin = publicSiteOrigin();
export const metadata = {
  metadataBase: new URL(process.env.APP_ORIGIN || 'http://localhost:3000'),
  title,
  description,
  alternates: publicOrigin ? { canonical: publicOrigin + '/' } : undefined,
  robots: { index: !!publicOrigin, follow: !!publicOrigin },
  openGraph: {
    title,
    description,
    locale: 'vi_VN',
    type: 'website',
    images: [{ url: '/images/escape-bay.jpg', alt: 'Thuyền trên vịnh biển' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/images/escape-bay.jpg'] },
};
export default function Home() {
  return <HomeDiscovery />;
}
