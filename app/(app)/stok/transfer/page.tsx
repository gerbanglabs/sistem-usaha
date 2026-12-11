import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import TransferStok, { type TfRow } from '@/components/TransferStok';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Transfer stok antar cabang' };

export default async function TransferPage() {
  const { supabase, business, role, usaha } = await getContext();
  if (!bisaKelola(role)) redirect('/stok');
  const tujuan = usaha.filter((u) => u.id !== business.id && (u.role === 'owner' || u.role === 'admin'));
  const [{ data: produk }, { data: riwayat }] = await Promise.all([
    supabase.from('products').select('id, name, stock, unit').eq('business_id', business.id).eq('track_stock', true).eq('active', true).gt('stock', 0).order('name').limit(1000),
    supabase.from('stock_transfers').select('id, from_business, to_business, number, items, note, created_at')
      .or(`from_business.eq.${business.id},to_business.eq.${business.id}`).order('created_at', { ascending: false }).limit(50),
  ]);
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/stok" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Transfer stok antar cabang</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Pindahkan stok dari {business.name} ke cabang lain milik Anda. Stok asal berkurang, stok tujuan bertambah. Barang yang belum ada di tujuan dibuat otomatis.</p>
      </div>
      <TransferStok
        asal={{ id: business.id, name: business.name }}
        tujuan={tujuan.map((u) => ({ id: u.id, name: u.name }))}
        semua={usaha.map((u) => ({ id: u.id, name: u.name }))}
        produk={(produk ?? []) as { id: string; name: string; stock: number; unit: string }[]}
        riwayat={(riwayat ?? []) as unknown as TfRow[]}
      />
    </>
  );
}
