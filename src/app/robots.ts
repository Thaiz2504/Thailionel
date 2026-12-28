import type { MetadataRoute } from 'next';
import { publicSiteOrigin } from '../lib/site.ts';

export default function robots(): MetadataRoute.Robots {
  const origin = publicSiteOrigin();
  if (!origin) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/auth/', '/trips', '/account', '/invite/', '/recover', '/login'],
    },
    sitemap: origin + '/sitemap.xml',
  };
}
