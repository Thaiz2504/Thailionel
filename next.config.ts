import type { NextConfig } from 'next';

const config: NextConfig = {
  turbopack: { root: import.meta.dirname },
  // Lõi nghiệp vụ import nhau bằng đuôi .ts (để chạy test bằng Node trực tiếp), nên không cần cấu hình thêm.
  poweredByHeader: false,
  async headers() {
    const production = process.env.NODE_ENV === 'production';
    const policy = [
      "default-src 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      'frame-src https://www.google.com/maps',
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'",
      // Static Next pages embed hydration scripts. Keep eval limited to development.
      "script-src 'self' 'unsafe-inline'" + (production ? '' : " 'unsafe-eval'"),
      production ? "connect-src 'self'" : "connect-src 'self' ws: wss:",
    ].join('; ');
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: policy },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};
export default config;
