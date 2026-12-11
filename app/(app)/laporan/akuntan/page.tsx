import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import { getContext, bisaKelola } from '@/lib/session';
import { rp } from '@/lib/format';
import { AKUN_LABEL } from '@/lib/biz';
import { rentangBulan } from '@/lib/akuntan';

export const metadata: Metadata = { title: 'Laporan untuk akuntan' };

type Lap = {
  nota: number; omzet: number; hpp: number; laba_kotor: number; pendapatan_lain: number; total_biaya: number; laba_bersih: number;
  prive: number; modal_disetor: number; belanja_bahan_tidak_dihitung: number;
  kas: { akun: string; awal: number; masuk: number; keluar: number; akhir: number }[];
};

export default async function AkuntanPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/laporan');
  const sp = await searchParams;
  const sekarang = new Date().toLocaleDateString('en-CA', { timeZone: business.timezone }).slice(0, 7);
  const bulan = rentangBulan(sp.bulan) ? (sp.bulan as string) : sekarang;
  const r = rentangBulan(bulan)!;
  const { data } = await supabase.rpc('rpt_akuntan', { p_business: business.id, p_from: r.dari, p_to: r.sampai });
  const l = data as Lap | null;
  const baris = (label: string, nilai: number, tebal = false) => (
    <div className="leader"><span className={tebal ? 'font-extrabold' : 'font-medium'}>{label}</span><i /><b className="num">{rp(Number(nilai))}</b></div>
  );
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/laporan" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Laporan untuk akuntan</h1>
        <p className="pb-3 text-[14px] leading-relaxed text-redam">Unduh rekap satu bulan dalam Excel: laba rugi, kas, penjualan, pembelian, modal, prive, piutang, dan hutang.</p>
      </div>
      <div className="space-y-4 px-5 pb-8">
        <form method="get" className="flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor="ak-bulan" className="text-[13px] font-bold text-redam">Bulan</label>
            <input id="ak-bulan" name="bulan" type="month" defaultValue={bulan} max={sekarang} className="mt-1.5 h-12 w-full rounded-xl bg-white px-3 text-[16px] font-semibold" />
          </div>
          <button type="submit" className="h-12 rounded-xl bg-white px-5 text-[15px] font-bold text-biru">Lihat</button>
        </form>
        {!l ? <p role="alert" className="rounded-2xl bg-white p-5 text-[15px]">Laporan belum bisa dimuat. Coba lagi.</p> : (
          <>
            <section className="nota px-5 pb-5 pt-4" aria-label="Laba rugi bulan ini">
              <h2 className="mb-2 text-[15px] font-extrabold">Laba rugi {bulan}</h2>
              <div className="space-y-2 text-[15px]">
                {baris('Penjualan bersih (tanpa pajak)', l.omzet)}
                {baris('Harga pokok (HPP)', l.hpp)}
                {baris('Pendapatan lain', l.pendapatan_lain)}
                {baris('Total biaya', l.total_biaya)}
                <div className="border-t border-dashed border-[#9AA5BE] pt-2">{baris('Laba bersih', l.laba_bersih, true)}</div>
              </div>
              <p className="mt-2 text-[13px] text-redam">{l.nota} nota. Belanja bahan dan prive tidak dihitung sebagai biaya.</p>
            </section>
            <section className="nota px-5 pb-5 pt-4" aria-label="Modal dan prive">
              <h2 className="mb-2 text-[15px] font-extrabold">Modal dan prive</h2>
              <div className="space-y-2 text-[15px]">
                {baris('Setoran modal', l.modal_disetor)}
                {baris('Prive (diambil pemilik)', l.prive)}
              </div>
            </section>
            <section className="nota px-5 pb-5 pt-4" aria-label="Kas dan rekening">
              <h2 className="mb-2 text-[15px] font-extrabold">Saldo kas dan rekening</h2>
              <div className="space-y-3 text-[15px]">
                {l.kas.map((k) => (
                  <div key={k.akun}>
                    {baris(AKUN_LABEL[k.akun] ?? k.akun, k.akhir, true)}
                    <p className="num text-[13px] text-redam">Awal {rp(Number(k.awal))}, masuk {rp(Number(k.masuk))}, keluar {rp(Number(k.keluar))}</p>
                  </div>
                ))}
              </div>
            </section>
            <a href={`/api/export/akuntan?bulan=${bulan}`} download className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-biru text-[16px] font-extrabold text-white"><Icon name="download" />Unduh Excel {bulan}</a>
            <p className="text-[13px] leading-relaxed text-redam">Ini rekap pembantu untuk akuntan, bukan laporan keuangan yang diaudit. Piutang dan hutang di file adalah posisi saat diunduh, bukan akhir bulan.</p>
          </>
        )}
      </div>
    </>
  );
}
