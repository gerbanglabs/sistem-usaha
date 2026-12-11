import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Sistem Usaha',
    short_name: 'Usaha',
    description: 'Kasir, stok, keuangan, dan laporan untuk usaha kecil.',
    start_url: '/',
    display: 'standalone',
    background_color: '#EEF1F6',
    theme_color: '#1F46C8',
    lang: 'id',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
