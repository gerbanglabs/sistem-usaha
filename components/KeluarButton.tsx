'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Icon from './Icon';
import Sheet from './Sheet';
import { bersihkanCacheHalaman, hapusSemuaAntrean, daftarAntrean, sinkronkan } from '@/lib/offline';

export default function KeluarButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [tertunda, setTertunda] = useState<number | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);

  async function selesaikanKeluar() {
    setBusy(true);
    await hapusSemuaAntrean(userId).catch(() => {});
    await bersihkanCacheHalaman();
    await createClient().auth.signOut();
    router.replace('/masuk');
    router.refresh();
  }

  async function keluar() {
    setBusy(true);
    setPesan(null);
    let n = 0;
    try { n = (await daftarAntrean(userId)).length; } catch { /* IndexedDB tidak tersedia: tidak ada antrean */ }
    if (n === 0) return selesaikanKeluar();
    setBusy(false);
    setTertunda(n);
  }

  async function kirimDulu() {
    setBusy(true);
    setPesan(null);
    await sinkronkan(createClient(), userId);
    const sisa = (await daftarAntrean(userId)).length;
    setBusy(false);
    if (sisa === 0) return selesaikanKeluar();
    setTertunda(sisa);
    setPesan(navigator.onLine ? 'Sebagian belum bisa terkirim. Buka "Lihat" di pita atas layar untuk memeriksanya.' : 'Belum ada internet. Tunggu sampai tersambung.');
  }

  return (
    <>
      <button type="button" onClick={keluar} disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-bold text-merah">
        <Icon name="logout" />{busy ? 'Memeriksa…' : 'Keluar dari akun'}
      </button>
      <Sheet open={tertunda !== null} title="Masih ada penjualan di perangkat" onClose={() => setTertunda(null)}>
        <p className="mt-1 text-[14px] leading-relaxed text-redam">
          Ada <b className="text-tinta">{tertunda}</b> penjualan yang belum terkirim ke server. Jika Anda keluar sekarang, data itu <b className="text-tinta">dihapus dari perangkat</b> dan tidak tercatat di usaha.
        </p>
        {pesan && <p role="alert" className="mt-3 rounded-xl bg-merah-muda px-4 py-3 text-[14px] font-semibold text-merah">{pesan}</p>}
        <button type="button" disabled={busy} onClick={kirimDulu} className="mt-5 h-14 w-full rounded-2xl bg-biru text-[16px] font-extrabold text-white disabled:bg-[#B9C2D4]">{busy ? 'Mengirim…' : 'Kirim dulu, lalu keluar'}</button>
        <button type="button" disabled={busy} onClick={selesaikanKeluar} className="mt-2 h-12 w-full rounded-xl text-[14px] font-bold text-merah">Tetap keluar dan hapus</button>
        <button type="button" onClick={() => setTertunda(null)} className="h-12 w-full rounded-xl text-[15px] font-bold">Batal</button>
      </Sheet>
    </>
  );
}
