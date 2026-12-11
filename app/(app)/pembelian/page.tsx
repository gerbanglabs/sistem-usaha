import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import PembelianList, { type PembelianRow } from '@/components/PembelianList';
import { getContext, bisaKelola } from '@/lib/session';
import { btnPrimary } from '@/lib/ui';

export const metadata: Metadata = { title: 'Pembelian' };

export default async function PembelianPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const { data } = await supabase
    .from('purchases')
    .select('id, number, total, paid, status, due_date, created_at, suppliers(name, phone), purchase_items(id, name, qty, cost)')
    .eq('business_id', business.id)
    .order('created_at', { ascending: false })
    .limit(100);
  const rows = ((data ?? []) as unknown as (Omit<PembelianRow, 'supplier'> & { suppliers: { name: string; phone: string | null } | null })[]).map(
    ({ suppliers, ...r }) => ({ ...r, supplier: suppliers?.name ?? null }),
  );
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">Pembelian dan hutang</h1>
      </div>
      <div className="px-5 pb-8">
        <Link href="/pembelian/baru" className={`${btnPrimary} flex items-center justify-center`}>Catat pembelian</Link>
        <Link href="/pembelian/po" className="mt-3 flex h-12 items-center justify-center rounded-xl bg-white text-[14px] font-bold text-biru">Pesanan ke pemasok (PO)</Link>
        <div className="mt-5"><PembelianList rows={rows} timezone={business.timezone} /></div>
      </div>
    </>
  );
}
