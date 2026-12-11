import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/Toast';
import RegistrarSW from '@/components/RegistrarSW';

export const metadata: Metadata = {
  title: { default: 'Sistem Usaha', template: '%s · Sistem Usaha' },
  description: 'Kasir, stok, keuangan, dan laporan untuk usaha kecil.',
  applicationName: 'Sistem Usaha',
  appleWebApp: { capable: true, title: 'Sistem Usaha', statusBarStyle: 'default' },
  icons: { apple: '/apple-touch-icon.png' },
};

// CSP memakai nonce baru per request, jadi semua halaman harus dirender dinamis.
export const dynamic = 'force-dynamic';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1F46C8',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body>
        <RegistrarSW />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
