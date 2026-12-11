import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import ImporProduk from '@/components/ImporProduk';
import Icon from '@/components/Icon';
import { getContext, bisaKelola } from '@/lib/session';
import { BIZ } from '@/lib/biz';

export const metadata: Metadata = { title: 'Impor produk' };

export default async function ImporPage() {
  const { business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/stok');
  const info = BIZ[business.type];
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/stok" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">Impor {info.itemL} dari Excel</h1>
      </div>
      <ImporProduk businessId={business.id} defaultTrack={info.tracksStock} itemL={info.itemL} />
    </>
  );
}
