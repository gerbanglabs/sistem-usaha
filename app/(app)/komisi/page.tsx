import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import KomisiPanel, { type BarisKomisi } from '@/components/KomisiPanel';
import { getContext, bisaKelola } from '@/lib/session';
import { rentang } from '@/lib/waktu';

export const metadata: Metadata = { title: 'Komisi' };

export default async function KomisiPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const pilih = ['hari', 'minggu', 'bulan', 'lalu'].includes(r ?? '') ? (r as string) : 'bulan';
  const { supabase, business, role, user } = await getContext();
  const { dari, sampai } = rentang(pilih, business.timezone);
  const { data, error } = await supabase.rpc('rpt_komisi', { p_business: business.id, p_from: dari, p_to: sampai });
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Komisi penjualan</h1>
        <p className="pb-3 text-[14px] leading-relaxed text-redam">Komisi = persen × total nota tidak batal yang dibuat karyawan itu (sudah dikurangi retur, termasuk nota tempo yang belum dilunasi). Ini hanya laporan untuk membantu gajian; pembayaran gaji dicatat sendiri lewat Uang.</p>
      </div>
      <KomisiPanel
        businessId={business.id}
        admin={bisaKelola(role)}
        userId={user.id}
        rows={(error ? [] : (data ?? [])) as BarisKomisi[]}
        pilih={pilih}
        dari={dari}
        sampai={sampai}
      />
    </>
  );
}
