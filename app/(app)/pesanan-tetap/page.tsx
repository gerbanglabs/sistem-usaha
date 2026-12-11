import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import PesananTetap, { type SoRow } from '@/components/PesananTetap';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Pesanan langganan' };

export default async function PesananTetapPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const [{ data: so }, { data: pel }, { data: prod }] = await Promise.all([
    supabase.from('standing_orders')
      .select('id, customer_id, label, items, frequency, next_on, term_days, note, active, last_run_on, last_sale_id')
      .eq('business_id', business.id).order('next_on').limit(100),
    supabase.from('customers').select('id, name').eq('business_id', business.id).order('name').limit(1000),
    supabase.from('products').select('id, name, price').eq('business_id', business.id).eq('active', true).eq('bahan', false).order('name').limit(1000),
  ]);
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Pesanan langganan</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Untuk pelanggan tetap yang memesan barang yang sama secara berkala. Saat jadwalnya tiba, tekan Buat nota: nota tempo dibuat dengan harga hari itu, lalu jadwal maju sendiri. Sistem tidak membuat nota otomatis, Anda yang menekan tombolnya.</p>
      </div>
      <PesananTetap
        businessId={business.id}
        timeZone={business.timezone}
        rows={(so ?? []) as unknown as SoRow[]}
        pelanggan={(pel ?? []) as { id: string; name: string }[]}
        produk={(prod ?? []) as { id: string; name: string; price: number }[]}
      />
    </>
  );
}
