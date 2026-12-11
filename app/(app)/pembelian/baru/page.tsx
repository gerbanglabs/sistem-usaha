import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import PembelianForm, { type ProdukBeli, type Pemasok } from '@/components/PembelianForm';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Catat pembelian' };

export default async function PembelianBaruPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const [pRes, cRes, sRes] = await Promise.all([
    supabase.from('products').select('id, name, unit').eq('business_id', business.id).eq('active', true).order('name'),
    supabase.rpc('product_costs', { p_business: business.id }),
    supabase.from('suppliers').select('id, name').eq('business_id', business.id).order('name'),
  ]);
  const costs = new Map(((cRes.data ?? []) as { id: string; cost: number }[]).map((c) => [c.id, Number(c.cost)]));
  const products: ProdukBeli[] = ((pRes.data ?? []) as { id: string; name: string; unit: string }[]).map((p) => ({ ...p, cost: costs.get(p.id) ?? 0 }));
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/pembelian" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">Catat pembelian</h1>
      </div>
      <div className="px-5 pb-8">
        <PembelianForm businessId={business.id} products={products} suppliers={(sRes.data ?? []) as Pemasok[]} />
      </div>
    </>
  );
}
