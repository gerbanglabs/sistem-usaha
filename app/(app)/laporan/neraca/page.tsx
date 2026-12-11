import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import { getContext, bisaKelola } from '@/lib/session';
import { rp } from '@/lib/format';
import { AKUN_LABEL } from '@/lib/biz';

export const metadata: Metadata = { title: 'Neraca sederhana' };

type Neraca = {
  kas: Record<string, number>; kas_total: number; piutang: number; persediaan: number; total_aset: number;
  hutang_pemasok: number; uang_muka_pesanan: number; total_kewajiban: number; modal_bersih: number;
  saldo_pelanggan?: number; modal_disetor?: number; prive?: number; laba_ditahan?: number;
};

export default async function NeracaPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/laporan');
  const { data } = await supabase.rpc('rpt_neraca', { p_business: business.id });
  const n = data as Neraca | null;
  const baris = (label: string, nilai: number | string, tebal = false, sub = false) => (
    <div className={`leader ${sub ? 'pl-4 text-redam' : ''}`}><span className={tebal ? 'font-extrabold' : 'font-medium'}>{label}</span><i /><b className="num">{rp(Number(nilai))}</b></div>
  );
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/laporan" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Neraca sederhana</h1>
        <p className="pb-3 text-[14px] leading-relaxed text-redam">{business.name}, posisi hari ini. Perkiraan dari data di aplikasi, bukan pembukuan akuntansi resmi.</p>
      </div>
      <div className="space-y-4 px-5 pb-8">
        {!n ? <p role="alert" className="rounded-2xl bg-white p-5 text-[15px]">Neraca belum bisa dimuat. Coba lagi.</p> : (
          <>
            <section className="nota px-5 pb-5 pt-4" aria-label="Aset">
              <h2 className="mb-2 text-[15px] font-extrabold">Aset (yang Anda miliki)</h2>
              <div className="space-y-2 text-[15px]">
                {baris('Kas dan rekening', n.kas_total)}
                {Object.entries(n.kas).sort(([a], [b]) => (a < b ? 1 : -1)).map(([k, v]) => <div key={k}>{baris(AKUN_LABEL[k] ?? k, v, false, true)}</div>)}
                {baris('Piutang pelanggan', n.piutang)}
                {baris('Persediaan barang', n.persediaan)}
                <div className="border-t border-dashed border-[#9AA5BE] pt-2">{baris('Total aset', n.total_aset, true)}</div>
              </div>
            </section>
            <section className="nota px-5 pb-5 pt-4" aria-label="Kewajiban">
              <h2 className="mb-2 text-[15px] font-extrabold">Kewajiban (yang harus Anda bayar atau serahkan)</h2>
              <div className="space-y-2 text-[15px]">
                {baris('Hutang ke pemasok', n.hutang_pemasok)}
                {baris('Uang muka pesanan pelanggan', n.uang_muka_pesanan)}
                {n.saldo_pelanggan !== undefined && baris('Saldo titipan pelanggan', n.saldo_pelanggan)}
                <div className="border-t border-dashed border-[#9AA5BE] pt-2">{baris('Total kewajiban', n.total_kewajiban, true)}</div>
              </div>
            </section>
            <section className="rounded-2xl bg-white p-5" aria-label="Modal bersih">
              <p className="text-[13px] font-bold text-redam">Modal bersih (aset dikurangi kewajiban)</p>
              <p className="num mt-1 text-[28px] font-extrabold">{rp(n.modal_bersih)}</p>
            </section>
            {n.modal_disetor !== undefined && (
              <section className="nota px-5 pb-5 pt-4" aria-label="Rincian modal">
                <h2 className="mb-2 text-[15px] font-extrabold">Asal modal bersih</h2>
                <div className="space-y-2 text-[15px]">
                  {baris('Modal disetor (setoran modal)', n.modal_disetor)}
                  {baris('Prive (diambil pemilik)', -(n.prive ?? 0))}
                  {baris('Laba ditahan', n.laba_ditahan ?? 0)}
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-redam">Catat setoran modal dan prive lewat menu Uang. Laba ditahan adalah sisanya: modal bersih dikurangi modal disetor, ditambah prive.</p>
              </section>
            )}
            <p className="text-[13px] leading-relaxed text-redam">Persediaan dihitung dari stok × modal terakhir tiap barang (stok minus tidak dihitung). Aset lain seperti peralatan, sewa, dan pinjaman di luar aplikasi tidak termasuk. Uang muka pesanan dihitung sebagai kewajiban sampai pesanan diselesaikan.</p>
          </>
        )}
      </div>
    </>
  );
}
