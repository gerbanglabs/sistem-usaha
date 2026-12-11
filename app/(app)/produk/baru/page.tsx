import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import ProdukForm from '@/components/ProdukForm';
import Icon from '@/components/Icon';
import { getContext, bisaKelola } from '@/lib/session';
import { BIZ } from '@/lib/biz';

export const metadata: Metadata = { title: 'Tambah' };

export default async function ProdukBaruPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/stok');
  const info = BIZ[business.type];
  const { data: cats } = await supabase.from('categories').select('id, name').eq('business_id', business.id).order('name');

  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/stok" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Batal</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">Tambah {info.itemL}</h1>
      </div>
      <ProdukForm
        businessId={business.id}
        itemL={info.itemL}
        defaultTrack={info.tracksStock}
        defaultUnit={info.unit}
        categories={cats ?? []}
        showBarcode={business.modules.includes('barcode')}
      />
    </>
  );
}
