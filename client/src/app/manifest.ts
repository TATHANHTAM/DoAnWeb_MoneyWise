import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MoneyWise — Quản lý thu chi cá nhân',
    short_name: 'MoneyWise',
    description: 'Theo dõi thu chi, ví tiền, cảnh báo ngân sách và xuất báo cáo Excel.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#fffdf7',
    theme_color: '#1d4ed8',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
