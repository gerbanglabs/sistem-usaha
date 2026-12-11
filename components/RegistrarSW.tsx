'use client';

import { useEffect } from 'react';

export default function RegistrarSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { /* tanpa SW aplikasi tetap jalan online */ });
  }, []);
  return null;
}
