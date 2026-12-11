import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import StokList, { type StokRow } from '@/components/StokList';
import Icon from '@/components/Icon';
import { getContext, bisaKelola, punyaIzin } from '@/lib/session';
import { BIZ } from '@/lib/biz';

export const metadata: Metadata = { title: 'Stok' };

export default async function StokPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await searchParams;
  const { supabase, business, role, usaha, izin } = await getContext();
  const info = BIZ[business.type];
  const manage = bisaKelola(role);
  const aturStok = punyaIzin(role, izin, 'stok');

  const { data } = await supabase
    .from('products')
    .select('id, name, price, stock, min_stock, track_stock, unit, active, bahan, paket')
    .eq('business_id', business.id)
    .order('active', { ascending: false })
    .order('name');

  return (
    <>
      <PageHeader
        title={info.item === 'Produk' ? 'Stok' : info.item}
        right={
          manage ? (
            <Link href="/produk/baru" aria-label={`Tambah ${info.itemL}`} className="grid h-11 w-11 place-items-center rounded-xl bg-biru text-white">
              <Icon name="plus" />
            </Link>
          ) : undefined
        }
      />
      {aturStok && <div className="px-5 pb-1"><Link href="/stok/opname" className="inline-flex h-11 items-center rounded-xl bg-white px-4 text-[14px] font-bold text-biru">Stok opname</Link>{usaha.length > 1 && <Link href="/stok/transfer" className="ml-2 inline-flex h-11 items-center rounded-xl bg-white px-4 text-[14px] font-bold text-biru">Transfer antar cabang</Link>}</div>}
      <StokList
        rows={(data ?? []) as StokRow[]}
        itemL={info.itemL}
        initialFilter={filter === 'menipis' ? 'menipis' : 'semua'}
        canManage={aturStok}
      />
    </>
  );
}
