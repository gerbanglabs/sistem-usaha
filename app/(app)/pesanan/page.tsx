import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import PesananDP, { type OrderRow } from '@/components/PesananDP';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Pesanan dan uang muka' };

export default async function PesananPage() {
  const { supabase, business, role } = await getContext();
  const [{ data: orders }, { data: produk }, { data: pelanggan }] = await Promise.all([
    supabase.from('orders')
      .select('id, number, customer_id, customer_name, items, est_total, dp_amount, dp_account, due_date, note, status, sale_id, closed_note, created_at')
      .eq('business_id', business.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('products').select('id, name, price').eq('business_id', business.id).eq('active', true).eq('bahan', false).order('name').limit(1000),
    supabase.from('customers').select('id, name').eq('business_id', business.id).order('name').limit(1000),
  ]);
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Pesanan dan uang muka</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Catat pesanan yang diambil nanti, terima DP lebih dulu. Saat pesanan diselesaikan, nota dibuat dan DP dihitung sebagai pembayaran. Stok baru berkurang saat selesai.</p>
      </div>
      <PesananDP
        businessId={business.id}
        timeZone={business.timezone}
        boleh_hangus={bisaKelola(role)}
        rows={(orders ?? []) as unknown as OrderRow[]}
        produk={(produk ?? []) as { id: string; name: string; price: number }[]}
        pelanggan={(pelanggan ?? []) as { id: string; name: string }[]}
      />
    </>
  );
}
