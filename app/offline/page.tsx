import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';

export const metadata: Metadata = { title: 'Tanpa internet' };

export default function OfflinePage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[440px] bg-kertas px-6 pb-10 pt-20">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-kuning-muda text-[#6B4E00]"><Icon name="store" className="h-7 w-7" /></div>
      <h1 className="mt-6 text-[28px] font-extrabold leading-tight tracking-tight">Anda sedang offline</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-redam">
        Halaman ini belum tersimpan di perangkat. Yang bisa dipakai tanpa internet hanya layar <b>Jual</b>: penjualan disimpan di perangkat dan dikirim otomatis saat internet kembali.
      </p>
      <Link href="/jual" className="mt-6 flex h-14 items-center justify-center rounded-2xl bg-biru text-[16px] font-extrabold text-white">Buka layar Jual</Link>
    </main>
  );
}
