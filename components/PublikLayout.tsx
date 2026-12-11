import Link from 'next/link';
import type { ReactNode } from 'react';
import { BRAND, waKontak } from '@/lib/brand';

export function Wordmark({ terang = false }: { terang?: boolean }) {
  return (
    <Link href="/tentang" className="flex min-h-11 items-center gap-2.5" aria-label={`${BRAND.nama}, halaman depan`}>
      <svg width="26" height="30" viewBox="0 0 26 30" aria-hidden="true">
        <path d="M2 1h22v24l-3.67-3-3.66 3-3.67-3-3.67 3-3.66-3L2 25z" fill={terang ? '#fff' : '#1f46c8'} />
        <path d="M7 8h12M7 13h12M7 18h7" stroke={terang ? '#1f46c8' : '#fff'} strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className={`whitespace-nowrap text-[17px] font-extrabold tracking-tight sm:text-[18px] ${terang ? 'text-white' : 'text-tinta'}`}>{BRAND.nama}</span>
    </Link>
  );
}

export default function PublikLayout({ children }: { children: ReactNode }) {
  const wa = waKontak(`Halo, saya mau bertanya tentang ${BRAND.nama}.`);
  return (
    <div className="min-h-dvh bg-kertas text-tinta">
      <a href="#isi" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:font-bold">Langsung ke isi halaman</a>
      <header className="mx-auto flex w-full max-w-[1040px] items-center justify-between gap-2 px-5 py-4">
        <Wordmark />
        <nav className="flex items-center gap-1 text-[15px] font-bold" aria-label="Menu utama">
          <Link href="/harga" className="hidden h-11 items-center rounded-lg px-3 sm:flex">Harga</Link>
          <Link href="/bantuan" className="hidden h-11 items-center rounded-lg px-3 sm:flex">Bantuan</Link>
          <Link href="/masuk" className="flex h-11 items-center rounded-lg px-2.5 sm:px-3">Masuk</Link>
          <Link href="/daftar" className="flex h-11 items-center whitespace-nowrap rounded-xl bg-biru px-3.5 text-white sm:px-4">Coba gratis</Link>
        </nav>
      </header>
      <main id="isi">{children}</main>
      <footer className="mt-20 border-t border-garis">
        <div className="mx-auto grid w-full max-w-[1040px] gap-8 px-5 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-[34ch] text-[14px] leading-relaxed text-redam">Kasir, stok, dan uang usaha kecil, dari satu HP.</p>
          </div>
          <div className="flex flex-col gap-1 text-[15px] font-semibold">
            <Link href="/harga" className="py-1.5">Harga</Link>
            <Link href="/bantuan" className="py-1.5">Pertanyaan umum</Link>
            <Link href="/masuk" className="py-1.5">Masuk</Link>
          </div>
          <div className="flex flex-col gap-1 text-[15px] font-semibold">
            <Link href="/syarat" className="py-1.5">Syarat penggunaan</Link>
            <Link href="/privasi" className="py-1.5">Kebijakan privasi</Link>
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="py-1.5">Tanya lewat WhatsApp</a>}
            {BRAND.email && <a href={`mailto:${BRAND.email}`} className="py-1.5">{BRAND.email}</a>}
          </div>
        </div>
        <p className="mx-auto w-full max-w-[1040px] px-5 pb-10 text-[13px] text-redam">© {new Date().getFullYear()} {BRAND.penyelenggara || BRAND.nama}</p>
      </footer>
    </div>
  );
}
