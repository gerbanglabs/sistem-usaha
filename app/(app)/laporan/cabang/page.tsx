import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import SegLinks from '@/components/SegLinks';
import { getContext, bisaKelola } from '@/lib/session';
import { angka, rp } from '@/lib/format';
import { PERIODE_LABEL, parsePeriode, type Periode } from '@/lib/types';

export const metadata: Metadata = { title: 'Ringkasan semua cabang' };

type Row = { business_id: string; name: string; omzet: number; laba: number; trx: number; piutang: number };

export default async function CabangPage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const sp = await searchParams;
  const { supabase, role, business } = await getContext();
  if (!bisaKelola(role)) redirect('/laporan');
  const periode: Periode = parsePeriode(sp.periode);
  const { data } = await supabase.rpc('rpt_semua_cabang', { p_period: periode });
  const rows = ((data as Row[] | null) ?? []).map((r) => ({ ...r, omzet: Number(r.omzet), laba: Number(r.laba), trx: Number(r.trx), piutang: Number(r.piutang) }));
  const tot = rows.reduce((a, r) => ({ omzet: a.omzet + r.omzet, laba: a.laba + r.laba, trx: a.trx + r.trx, piutang: a.piutang + r.piutang }), { omzet: 0, laba: 0, trx: 0, piutang: 0 });
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/laporan" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Ringkasan semua cabang</h1>
        <p className="pb-3 text-[14px] leading-relaxed text-redam">Hanya cabang tempat Anda pemilik atau admin. Angkanya sama dengan laporan masing-masing cabang.</p>
      </div>
      <div className="space-y-4 px-5 pb-8">
        <SegLinks items={(['hari', 'minggu', 'bulan'] as Periode[]).map((k) => [k, PERIODE_LABEL[k]] as [string, string])} value={periode} hrefFor={(k) => `/laporan/cabang?periode=${k}`} />
        <div className="rounded-2xl bg-white p-4" aria-label="Total semua cabang">
          <p className="text-[13px] font-bold text-redam">Total {rows.length} cabang · {PERIODE_LABEL[periode]}</p>
          <p className="num mt-1 text-[28px] font-extrabold">{rp(tot.omzet)}</p>
          <p className="text-[14px] text-redam">{angka(tot.trx)} transaksi · laba kotor {rp(tot.laba)} · piutang {rp(tot.piutang)}</p>
        </div>
        <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {rows.map((r) => (
            <div key={r.business_id} className="px-4 py-3.5" data-cabang={r.name}>
              <p className="text-[15px] font-bold">{r.name}{r.business_id === business.id ? ' (aktif)' : ''}</p>
              <p className="num text-[18px] font-extrabold">{rp(r.omzet)}</p>
              <p className="text-[13px] text-redam">{angka(r.trx)} transaksi · laba kotor {rp(r.laba)} · piutang {rp(r.piutang)}</p>
            </div>
          ))}
        </div>
        <p className="text-[13px] leading-relaxed text-redam">Omzet tidak termasuk pajak. Untuk melihat rincian satu cabang, pindah ke cabang itu lewat pemilih usaha, lalu buka Laporan.</p>
      </div>
    </>
  );
}
