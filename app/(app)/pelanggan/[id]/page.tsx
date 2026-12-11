import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import PelangganDetail from '@/components/PelangganDetail';
import SaldoPelanggan, { type SaldoRiwayat } from '@/components/SaldoPelanggan';
import HargaPelanggan, { type BarangOpsi, type HargaKhusus } from '@/components/HargaPelanggan';
import { getContext, bisaKelola } from '@/lib/session';
import { angka, rp, tanggal } from '@/lib/format';

export const metadata: Metadata = { title: 'Profil pelanggan' };

export default async function PelangganProfilPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, business, role } = await getContext();
  const [cRes, stRes, sRes, rRes, tRes, hRes, bRes, sdList, sdHist] = await Promise.all([
    supabase.from('customers').select('id, name, phone, note').eq('id', id).eq('business_id', business.id).maybeSingle(),
    supabase.rpc('customer_stats', { p_business: business.id, p_customer: id }),
    supabase.from('sales').select('id, number, total, paid, status, created_at').eq('business_id', business.id).eq('customer_id', id).order('created_at', { ascending: false }).limit(15),
    supabase.from('loyalty_redemptions').select('id, points, note, created_at').eq('customer_id', id).order('created_at', { ascending: false }).limit(10),
    supabase.from('sales').select('total, paid').eq('business_id', business.id).eq('customer_id', id).eq('status', 'tempo'),
    supabase.from('customer_prices').select('id, product_id, price').eq('customer_id', id),
    bisaKelola(role) ? supabase.from('products').select('id, name, price, unit').eq('business_id', business.id).eq('active', true).eq('bahan', false).order('name').limit(1000) : Promise.resolve({ data: [] }),
    supabase.rpc('saldo_pelanggan_list', { p_business: business.id }),
    supabase.rpc('saldo_riwayat', { p_business: business.id, p_customer: id, p_limit: 30 }),
  ]);
  const saldo = Number(((sdList.data ?? []) as { customer_id: string; saldo: number }[]).find((x) => x.customer_id === id)?.saldo ?? 0);
  const riwayatSaldo = (sdHist.data ?? []) as SaldoRiwayat[];
  const c = cRes.data as { id: string; name: string; phone: string | null; note: string | null } | null;
  if (!c) notFound();
  const st = (stRes.data as { trx: number; spent: number; last_at: string | null; points_earned: number; points_used: number }[] | null)?.[0];
  const sales = (sRes.data ?? []) as { id: string; number: string; total: number; paid: number; status: string; created_at: string }[];
  const reds = (rRes.data ?? []) as { id: string; points: number; note: string | null; created_at: string }[];
  const hutang = ((tRes.data ?? []) as { total: number; paid: number }[]).reduce((a, s) => a + Number(s.total) - Number(s.paid), 0);
  const hariLalu = st?.last_at ? Math.max(0, Math.floor((Date.now() - new Date(st.last_at).getTime()) / 86400000)) : null;
  const aktif = Number(business.loyalty_rupiah) > 0;
  const sisa = Math.max(0, Number(st?.points_earned ?? 0) - Number(st?.points_used ?? 0));

  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/pelanggan" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Pelanggan</Link>
      </div>
      <div className="px-5 pb-8">
        <PelangganDetail
          customer={c}
          businessName={business.name}
          stat={{ trx: Number(st?.trx ?? 0), spent: Number(st?.spent ?? 0), hariLalu, hutang }}
          loyalty={{ aktif, rupiahPerPoin: Number(business.loyalty_rupiah), sisa, dapat: Number(st?.points_earned ?? 0) }}
          bisaUbah={bisaKelola(role)}
        />

        <SaldoPelanggan businessId={business.id} customerId={id} customerName={c?.name ?? ''} saldo={saldo} riwayat={riwayatSaldo} bisaKelola={bisaKelola(role)} timezone={business.timezone} />

        {(bisaKelola(role) || (hRes.data ?? []).length > 0) && bisaKelola(role) && (
          <HargaPelanggan businessId={business.id} customerId={c.id} barang={(bRes.data ?? []) as unknown as BarangOpsi[]} harga={(hRes.data ?? []) as unknown as HargaKhusus[]} />
        )}

        <h2 className="mt-7 text-[17px] font-extrabold">Nota terakhir</h2>
        {sales.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white p-5 text-center text-[14px] text-redam">Belum ada nota untuk pelanggan ini. Pilih pelanggan ini saat membuat penjualan agar belanjanya tercatat.</p>
        ) : (
          <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
            {sales.map((s) => (
              <Link key={s.id} href={`/struk/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                <span><b className="block">{s.number}</b><span className="text-redam">{tanggal(s.created_at, business.timezone)}{s.status === 'batal' ? ' · batal' : s.status === 'tempo' ? ' · belum lunas' : ''}</span></span>
                <b className={`num ${s.status === 'batal' ? 'text-redam line-through' : ''}`}>{rp(s.total)}</b>
              </Link>
            ))}
          </div>
        )}

        {aktif && reds.length > 0 && (
          <>
            <h2 className="mt-7 text-[17px] font-extrabold">Penukaran poin</h2>
            <ul className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white text-[14px]">
              {reds.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3"><span>{r.note || 'Penukaran poin'}<span className="block text-redam">{tanggal(r.created_at, business.timezone)}</span></span><b className="num">−{angka(r.points)}</b></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
