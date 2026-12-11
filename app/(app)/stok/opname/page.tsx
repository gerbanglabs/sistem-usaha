import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import OpnameForm, { type OpnameRow } from '@/components/OpnameForm';
import { getContext, punyaIzin } from '@/lib/session';

export const metadata: Metadata = { title: 'Stok opname' };

export default async function OpnamePage() {
  const { supabase, business, role, izin } = await getContext();
  if (!punyaIzin(role, izin, 'stok')) redirect('/stok');
  const { data } = await supabase
    .from('products')
    .select('id, name, stock, unit, bahan')
    .eq('business_id', business.id)
    .eq('track_stock', true)
    .eq('active', true)
    .order('name')
    .limit(1000);
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/stok" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Stok opname</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Hitung stok fisik, isi hasilnya. Hanya barang yang jumlahnya berbeda yang diubah, dan setiap selisih tercatat di riwayat stok.</p>
      </div>
      <OpnameForm businessId={business.id} rows={(data ?? []) as unknown as OpnameRow[]} />
    </>
  );
}
