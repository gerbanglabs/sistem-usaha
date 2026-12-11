import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import SegLinks from '@/components/SegLinks';
import BarChart from '@/components/BarChart';
import Icon from '@/components/Icon';
import { getContext, bisaKelola, punyaIzin } from '@/lib/session';
import { angka, rp } from '@/lib/format';
import { PERIODE_LABEL, parsePeriode, type Periode } from '@/lib/types';

export const metadata: Metadata = { title: 'Laporan' };

type Summary = { omzet: number; laba: number; trx: number; prev_omzet: number; piutang: number };
type Point = { bucket: string; omzet: number; trx: number };
type LabaRugi = { omzet: number; pendapatan_lain: number; hpp: number; laba_kotor: number; biaya: { kategori: string; jumlah: number }[]; total_biaya: number; laba_bersih: number; belanja_bahan_tidak_dihitung: number };
type Top = { item_name: string; total_qty: number; total_omzet: number };

const JUDUL: Record<Periode, string> = { hari: 'Penjualan per jam', minggu: 'Penjualan per hari', bulan: 'Penjualan per hari' };

function labelBucket(bucket: string, periode: Periode) {
  if (periode === 'hari') return bucket.slice(11, 13);
  const d = new Date(bucket.slice(0, 10) + 'T00:00:00Z');
  return periode === 'minggu'
    ? d.toLocaleDateString('id-ID', { weekday: 'short', timeZone: 'UTC' })
    : String(d.getUTCDate());
}

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const sp = await searchParams;
  const { supabase, business, role, usaha, izin } = await getContext();
  const manage = bisaKelola(role);
  const lihat = punyaIzin(role, izin, 'laporan'); // kasir dengan izin laporan melihat laba rugi dan arus kas
  // Kasir hanya melihat ringkasan hari ini
  const periode: Periode = lihat ? parsePeriode(sp.periode) : 'hari';
  const bid = business.id;

  const [sumRes, serRes, topRes, flowRes, plRes] = await Promise.all([
    supabase.rpc('rpt_summary', { p_business: bid, p_period: periode }),
    supabase.rpc('rpt_series', { p_business: bid, p_period: periode }),
    supabase.rpc('rpt_top', { p_business: bid, p_period: periode, p_limit: 5 }),
    lihat ? supabase.rpc('rpt_cash_flow', { p_business: bid, p_period: periode }) : Promise.resolve({ data: null }),
    lihat ? supabase.rpc('rpt_profit_loss', { p_business: bid, p_period: periode }) : Promise.resolve({ data: null }),
  ]);
  const pl = (plRes.data as LabaRugi | null) ?? null;

  const s: Summary = (sumRes.data as Summary[] | null)?.[0] ?? { omzet: 0, laba: 0, trx: 0, prev_omzet: 0, piutang: 0 };
  const series = ((serRes.data as Point[] | null) ?? []).map((p) => ({ label: labelBucket(p.bucket, periode), value: Number(p.omzet) }));
  const top = (topRes.data as Top[] | null) ?? [];
  const flow = (flowRes.data as { masuk: number; keluar: number }[] | null)?.[0];

  const omzet = Number(s.omzet);
  const trx = Number(s.trx);
  const laba = Number(s.laba);
  const margin = omzet > 0 ? (laba / omzet) * 100 : 0;
  const maxQty = Math.max(...top.map((t) => Number(t.total_qty)), 1);
  const kosong = trx === 0;

  return (
    <>
      <PageHeader title="Laporan" />
      <div className="px-5 pb-6">
        {lihat && (
          <SegLinks
            items={(Object.keys(PERIODE_LABEL) as Periode[]).map((k) => [k, PERIODE_LABEL[k]])}
            value={periode}
            hrefFor={(k) => `/laporan?periode=${k}`}
          />
        )}

        {manage && <Link href="/laporan/neraca" className="mt-3 flex h-12 items-center justify-center rounded-xl bg-white text-[14px] font-bold text-biru">Neraca sederhana</Link>}
        {manage && <Link href="/laporan/akuntan" className="mt-3 flex h-12 items-center justify-center rounded-xl bg-white text-[14px] font-bold text-biru">Laporan bulanan untuk akuntan</Link>}
        {manage && usaha.filter((u) => u.role === 'owner' || u.role === 'admin').length > 1 && (
          <Link href="/laporan/cabang" className="mt-3 flex h-12 items-center justify-center rounded-xl bg-white text-[14px] font-bold text-biru">Ringkasan semua cabang</Link>
        )}

        <div className="nota mt-4 px-5 pb-6 pt-5">
          <p className="text-[13px] font-semibold text-redam">Omzet {PERIODE_LABEL[periode].toLowerCase()}</p>
          <p className="num mt-1 text-[34px] font-extrabold leading-none tracking-tight">{rp(omzet)}</p>
          <div className="mt-4 space-y-2.5 text-[15px]">
            {lihat && <div className="leader"><span className="font-medium">Laba kotor</span><i /><b className="num">{rp(laba)}</b></div>}
            {lihat && <div className="leader"><span className="font-medium">Margin</span><i /><b className="num">{margin.toFixed(1).replace('.', ',')}%</b></div>}
            <div className="leader"><span className="font-medium">Transaksi</span><i /><b className="num">{angka(trx)}</b></div>
            <div className="leader"><span className="font-medium">Rata-rata per transaksi</span><i /><b className="num">{rp(trx > 0 ? omzet / trx : 0)}</b></div>
            {lihat && <div className="leader"><span className="font-medium">Piutang berjalan</span><i /><b className="num">{rp(s.piutang)}</b></div>}
          </div>
        </div>

        {lihat && pl && (
          <section className="nota mt-5 px-5 pb-6 pt-5" aria-label="Laba rugi">
            <h2 className="text-[17px] font-extrabold">Laba rugi {PERIODE_LABEL[periode].toLowerCase()}</h2>
            <div className="mt-3 space-y-2.5 text-[15px]">
              <div className="leader"><span>Penjualan bersih</span><i /><b className="num">{rp(pl.omzet)}</b></div>
              {Number(pl.pendapatan_lain) > 0 && <div className="leader"><span>Pendapatan lain</span><i /><b className="num">{rp(pl.pendapatan_lain)}</b></div>}
              <div className="leader"><span>Modal barang terjual</span><i /><b className="num">−{rp(pl.hpp)}</b></div>
              <div className="leader border-t-2 border-dashed border-garis pt-2.5"><span className="font-bold">Laba kotor</span><i /><b className="num">{rp(pl.laba_kotor)}</b></div>
              {pl.biaya.length === 0 ? (
                <p className="text-[13px] text-redam">Belum ada biaya operasional dicatat. Catat sewa, gaji, listrik di menu Uang → Catat uang keluar.</p>
              ) : (
                pl.biaya.map((b) => <div key={b.kategori} className="leader"><span>{b.kategori}</span><i /><b className="num">−{rp(b.jumlah)}</b></div>)
              )}
              <div className="leader border-t-2 border-dashed border-garis pt-2.5"><span className="font-bold">Laba bersih</span><i /><b className={`num text-[18px] ${Number(pl.laba_bersih) < 0 ? 'text-merah' : ''}`}>{rp(pl.laba_bersih)}</b></div>
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-redam">
              Biaya = uang keluar yang Anda catat sendiri. Pembelian stok tidak dihitung sebagai biaya karena sudah masuk modal barang saat terjual{Number(pl.belanja_bahan_tidak_dihitung) > 0 ? `; "Belanja bahan" ${rp(pl.belanja_bahan_tidak_dihitung)} juga tidak dihitung` : ''}. Ini laporan sederhana, bukan pengganti pembukuan akuntan.
            </p>
          </section>
        )}

        <div className="mt-5 rounded-2xl bg-white p-4">
          <p className="text-[15px] font-extrabold">{JUDUL[periode]}</p>
          {kosong ? (
            <p className="py-8 text-center text-[14px] text-redam">Belum ada penjualan pada periode ini.</p>
          ) : (
            <div className="mt-3">
              <BarChart data={series} labelEvery={periode === 'hari' ? 3 : periode === 'bulan' ? 5 : 1} ariaLabel={JUDUL[periode]} />
            </div>
          )}
        </div>

        {top.length > 0 && (
          <>
            <h2 className="mt-7 text-[18px] font-extrabold">Paling laku</h2>
            <div className="mt-2 space-y-3">
              {top.map((t, i) => (
                <div key={t.item_name}>
                  <div className="flex items-baseline justify-between gap-3 text-[15px]">
                    <span className="font-bold">{i + 1}. {t.item_name}</span>
                    <span className="num font-semibold text-redam">{angka(t.total_qty)} · {rp(t.total_omzet)}</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-[#DCE2EE]"><div className={`h-2 rounded-full ${i === 0 ? 'bg-biru' : 'bg-[#9DB1EA]'}`} style={{ width: `${(Number(t.total_qty) / maxQty) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </>
        )}

        {lihat && flow && (
          <div className="mt-7 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-daun-muda p-4"><p className="text-[13px] font-semibold text-[#14693F]">Uang masuk</p><p className="num mt-1 text-[18px] font-extrabold text-[#14693F]">{rp(flow.masuk)}</p></div>
            <div className="rounded-2xl bg-merah-muda p-4"><p className="text-[13px] font-semibold text-[#A42A1E]">Uang keluar</p><p className="num mt-1 text-[18px] font-extrabold text-[#A42A1E]">{rp(flow.keluar)}</p></div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Link href="/riwayat" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-bold"><Icon name="list" />Riwayat nota</Link>
          {manage && (
            <a href={`/api/export?periode=${periode}`} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-bold"><Icon name="download" />Ekspor Excel</a>
          )}
        </div>
      </div>
    </>
  );
}
