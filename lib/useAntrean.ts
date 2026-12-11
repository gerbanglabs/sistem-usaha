'use client';

import { useCallback, useEffect, useState } from 'react';
import { daftarAntrean, type AntreanRec } from './offline';

export function useAntrean(userId: string) {
  const [daftar, setDaftar] = useState<AntreanRec[]>([]);
  const muat = useCallback(async () => {
    try { setDaftar(await daftarAntrean(userId)); } catch { setDaftar([]); }
  }, [userId]);
  useEffect(() => {
    muat();
    const h = () => { muat(); };
    window.addEventListener('antrean-berubah', h);
    document.addEventListener('visibilitychange', h);
    return () => { window.removeEventListener('antrean-berubah', h); document.removeEventListener('visibilitychange', h); };
  }, [muat]);
  return { daftar, muat };
}
