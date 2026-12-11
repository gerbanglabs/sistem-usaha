'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { hapusAntrean, sinkronkan, ubahAntrean } from '@/lib/offline';
import { useAntrean } from '@/lib/useAntrean';
import { angka, rp, tanggalWaktu } from '@/lib/format';
import { pesanError } from '@/lib/ui';

/** Pita status offline + pengirim otomatis antrean penjualan. Dipasang sekali di layout aplikasi. */
export default function AntreanStatus({ userId, timezone }: { userId: string; timezone: string }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const { daftar, muat } = useAntrean(userId);
  const [online, setOnline] = useState(true);
  const [mengirim, setMengirim] = useState(false);
  const [buka, setBuka] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const hangatTerakhir = useRef(0);
  const kirimUlang = useRef<() => void>(() => {});

  const hangatkan = useCallback(() => {
    if (!('serviceWorker' in navigator) || Date.now() - hangatTerakhir.current < 120000) return;
    hangatTerakhir.current = Date.now();
    navigator.serviceWorker.ready.then((r) => r.active?.postMessage('hangatkan')).catch(() => {});
  }, []);

  const kirim = useCallback(async () => {
    if (!navigator.onLine) return;
    setMengirim(true);
    setPesan(null);
    const h = await sinkronkan(supabase, userId);
    setMengirim(false);
    await muat();
    if (h.terkirim > 0) toast(`${h.terkirim} penjualan offline sudah terkirim`);
    if (h.terkirim + h.gagal + h.selisih > 0) router.refresh();
    if (h.berhenti === 'masuk') setPesan('Sesi Anda habis. Masuk lagi agar penjualan di perangkat bisa dikirim.');
    if (h.berhenti === 'jaringan') {
      setPesan('Koneksi belum stabil. Akan dicoba lagi otomatis.');
      setTimeout(() => { if (navigator.onLine) kirimUlang.current(); }, 4000);
    }
  }, [supabase, userId, muat, toast, router]);

  useEffect(() => { kirimUlang.current = kirim; }, [kirim]);

  useEffect(() => {
    setOnline(navigator.onLine);
    // Berganti akun di perangkat yang sama: salinan halaman akun sebelumnya tidak boleh tersaji offline
    try {
      const terakhir = localStorage.getItem('uid-terakhir');
      if (terakhir && terakhir !== userId) {
        navigator.serviceWorker?.ready.then((r) => r.active?.postMessage('bersihkan')).catch(() => {});
        hangatTerakhir.current = 0;
      }
      localStorage.setItem('uid-terakhir', userId);
    } catch { /* penyimpanan dinonaktifkan */ }
    hangatkan();
    kirim();
    const on = () => { setOnline(true); hangatkan(); kirim(); };
    const off = () => setOnline(false);
    const lihat = () => { if (document.visibilityState === 'visible') hangatkan(); };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    document.addEventListener('visibilitychange', lihat);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      document.removeEventListener('visibilitychange', lihat);
    };
  }, [userId, hangatkan, kirim]);

  // Coba lagi tiap 30 detik selama masih ada yang menunggu
  const menunggu = daftar.filter((r) => r.status === 'menunggu').length;
  useEffect(() => {
    if (!menunggu || !online) return;
    const t = setInterval(kirim, 15000);
    return () => clearInterval(t);
  }, [menunggu, online, kirim]);

  // Lembar tertutup otomatis begitu antrean kosong (jangan terbuka lagi sendiri saat ada antrean baru)
  useEffect(() => { if (daftar.length === 0) setBuka(false); }, [daftar.length]);

  const perluCek = daftar.filter((r) => r.status !== 'menunggu').length;
  if (online && daftar.length === 0 && !pesan) return null;

  const gaya = !online ? 'bg-kuning-muda text-[#6B4E00]' : perluCek > 0 ? 'bg-merah-muda text-merah' : 'bg-biru-muda text-biru';
  const teks = !online
    ? `Tanpa internet. Penjualan disimpan di perangkat dan dikirim otomatis nanti.${menunggu ? ` (${angka(menunggu)} menunggu)` : ''}`
    : perluCek > 0
      ? `${angka(perluCek)} penjualan perlu dicek`
      : mengirim
        ? 'Mengirim penjualan…'
        : `${angka(menunggu)} penjualan menunggu dikirim`;

  return (
    <>
      <button type="button" onClick={() => setBuka(true)} className={`sticky top-0 z-30 flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left text-[13.5px] font-bold ${gaya}`}>
        <span role="status">{teks}</span>
        {daftar.length > 0 && <span className="shrink-0 underline">Lihat</span>}
      </button>

      <Sheet open={buka} title="Penjualan di perangkat" onClose={() => setBuka(false)}>
        <p className="mt-1 text-[14px] text-redam">Penjualan yang dicatat saat offline. Server tetap menentukan harga dan stok yang berlaku.</p>
        {pesan && <p role="alert" className={pesanError}>{pesan}</p>}
        <div className="mt-3 space-y-3">
          {daftar.length === 0 && <p className="rounded-2xl bg-white p-4 text-[15px] text-redam">Antrean kosong. Semua penjualan sudah terkirim.</p>}
          {daftar.map((r) => (
            <div key={r.id} className="rounded-2xl bg-white p-3.5" data-status={r.status}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-redam">{tanggalWaktu(r.createdAt, timezone)}</span>
                <span className="num text-[16px] font-extrabold">{rp(r.ringkas.total)}</span>
              </div>
              <p className="mt-1 text-[14px] font-semibold">{r.ringkas.baris.map((b) => `${b.nama} ×${angka(b.qty)}`).join(', ')}</p>
              <p className={`mt-1 text-[13px] font-bold ${r.status === 'menunggu' ? 'text-biru' : 'text-merah'}`}>
                {r.status === 'menunggu' ? 'Menunggu dikirim' : r.status === 'gagal' ? 'Ditolak server' : 'Perlu dicek'}
              </p>
              {r.pesan && <p className="mt-0.5 text-[13px] text-redam">{r.pesan}</p>}
              {r.status === 'gagal' && (
                <div className="mt-2 flex gap-4 text-[13px] font-bold">
                  <button type="button" onClick={async () => { await ubahAntrean(r.id, { status: 'menunggu', pesan: undefined }); kirim(); }} className="text-biru">Coba lagi</button>
                  <button type="button" onClick={async () => { if (window.confirm('Hapus penjualan ini dari perangkat? Pastikan sudah dicatat manual.')) await hapusAntrean(r.id); }} className="text-merah">Hapus</button>
                </div>
              )}
              {r.status === 'selisih' && (
                <button type="button" onClick={() => hapusAntrean(r.id)} className="mt-2 text-[13px] font-bold text-biru">Sudah saya cek, tutup</button>
              )}
            </div>
          ))}
        </div>
        {menunggu > 0 && (
          <button type="button" disabled={!online || mengirim} onClick={kirim} className="mt-4 h-12 w-full rounded-xl bg-biru text-[15px] font-bold text-white disabled:bg-[#B9C2D4]">
            {mengirim ? 'Mengirim…' : online ? 'Kirim sekarang' : 'Menunggu internet'}
          </button>
        )}
      </Sheet>
    </>
  );
}
