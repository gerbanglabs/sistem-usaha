import Link from 'next/link';
import { rp, angka } from '@/lib/format';

export interface PaketPublik { code: string; tier: 'usaha' | 'bisnis'; name: string; price: number; days: number; max_products: number; max_members: number }

const NAMA = { usaha: 'Usaha', bisnis: 'Bisnis' } as const;
const SEMUA = ['Kasir, stok, uang masuk dan keluar, piutang', 'Jual tanpa sinyal, terkirim otomatis', 'Pembelian dan hutang pemasok, laporan', 'Impor dan ekspor Excel, jejak aktivitas'];

/** Dua nota langganan: Usaha dan Bisnis. Harga dibaca dari database, jadi selalu sama dengan yang ditagih. */
export default function DaftarHarga({ paket }: { paket: PaketPublik[] }) {
  const tiers = (['usaha', 'bisnis'] as const).map((t) => {
    const p = paket.filter((x) => x.tier === t);
    const bulan = p.find((x) => x.days <= 31);
    const tahun = p.find((x) => x.days >= 360);
    return { t, bulan, tahun };
  }).filter((x) => x.bulan);
  if (tiers.length === 0) return <p className="rounded-2xl bg-white p-6 text-[15px] text-redam">Daftar harga sedang diperbarui. Coba lagi sebentar lagi.</p>;

  return (
    <div className="grid items-start gap-8 md:grid-cols-2">
      {tiers.map(({ t, bulan, tahun }) => {
        const hemat = tahun && bulan ? bulan.price * 12 - tahun.price : 0;
        return (
          <article key={t} className="nota px-6 pb-8 pt-6" aria-label={`Paket ${NAMA[t]}`}>
            <h3 className="text-[22px] font-extrabold tracking-tight">{NAMA[t]}</h3>
            <p className="mt-1 text-[14px] text-redam">{t === 'usaha' ? 'Untuk usaha dengan satu sampai tiga orang.' : 'Untuk usaha dengan banyak barang dan tim yang lebih besar.'}</p>
            <p className="mt-5 font-struk text-[40px] font-bold leading-none tracking-tight" data-harga={bulan!.code}>
              {rp(bulan!.price)}<span className="ml-1 text-[16px] font-normal text-redam">per bulan</span>
            </p>
            {tahun && hemat > 0 && (
              <p className="mt-2 text-[14px] text-redam">Atau <b className="text-tinta">{rp(tahun.price)}</b> setahun, hemat {rp(hemat)}.</p>
            )}
            <div className="mt-6 space-y-2.5 border-t-2 border-dashed border-garis pt-5 text-[15px]">
              <div className="leader"><span>Produk</span><i /><b className="font-struk">{angka(bulan!.max_products)}</b></div>
              <div className="leader"><span>Anggota tim</span><i /><b className="font-struk">{angka(bulan!.max_members)}</b></div>
            </div>
            <ul className="mt-5 space-y-2 text-[14.5px] leading-snug">
              {SEMUA.map((s) => <li key={s} className="flex gap-2.5"><svg className="mt-0.5 shrink-0" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 9.5l3.5 3.5 7.5-8" fill="none" stroke="#1e8e5a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>{s}</li>)}
            </ul>
            <Link href="/daftar" className="mt-7 flex h-14 items-center justify-center rounded-2xl bg-biru text-[16px] font-extrabold text-white">Coba gratis 14 hari</Link>
          </article>
        );
      })}
    </div>
  );
}
