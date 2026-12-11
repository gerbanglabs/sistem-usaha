import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import POManager, { type PORow } from '@/components/POManager';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Pesanan ke pemasok' };

export default async function POPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const [{ data: po }, { data: sup }, { data: prod }] = await Promise.all([
    supabase.from('purchase_orders')
      .select('id, number, supplier_id, items, est_total, expected_on, note, status, purchase_id, created_at, suppliers(name, phone)')
      .eq('business_id', business.id).order('created_at', { ascending: false }).limit(100),
    supabase.from('suppliers').select('id, name').eq('business_id', business.id).order('name').limit(500),
    supabase.from('products').select('id, name, cost, unit').eq('business_id', business.id).eq('active', true).order('name').limit(1000),
  ]);
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/pembelian" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Pesanan ke pemasok</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Buat daftar belanja, kirim ke pemasok lewat WhatsApp. Stok dan uang baru berubah saat Anda menekan Barang datang, yang otomatis dicatat sebagai pembelian.</p>
      </div>
      <POManager
        businessId={business.id}
        rows={(po ?? []) as unknown as PORow[]}
        pemasok={(sup ?? []) as { id: string; name: string }[]}
        produk={(prod ?? []) as { id: string; name: string; cost: number; unit: string | null }[]}
        namaUsaha={business.name}
      />
    </>
  );
}
