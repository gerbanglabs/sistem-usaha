import Link from 'next/link';
import type { Langganan } from '@/lib/langganan';

/** Pita pengingat langganan di atas aplikasi. Tidak tampil bila langganan sehat. */
export default function LanggananBanner({ l, bisaBayar }: { l: Langganan | null; bisaBayar: boolean }) {
  if (!l) return null;
  const berakhir = l.status === 'berakhir';
  if (!berakhir && l.sisa_hari > 5) return null;
  const teks = berakhir
    ? 'Langganan berakhir. Aplikasi hanya bisa dilihat, belum bisa mencatat penjualan.'
    : l.status === 'coba'
      ? `Masa coba gratis tinggal ${l.sisa_hari} hari.`
      : `Langganan berakhir ${l.sisa_hari} hari lagi.`;
  return (
    <div className={`no-print flex items-center justify-between gap-3 px-5 py-2.5 text-[13.5px] font-bold ${berakhir ? 'bg-merah-muda text-merah' : 'bg-kuning-muda text-[#6B4E00]'}`}>
      <span role="status">{teks}</span>
      <Link href="/langganan" className="shrink-0 underline">{bisaBayar ? 'Perpanjang' : 'Lihat'}</Link>
    </div>
  );
}
