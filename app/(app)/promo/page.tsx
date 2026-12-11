import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import PromoManager, { type PromoRow } from '@/components/PromoManager';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Promo dan voucher' };

export default async function PromoPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const { data } = await supabase
    .from('promos')
    .select('id, name, kind, value, code, min_subtotal, starts_on, ends_on, jam_mulai, jam_selesai, max_uses, used_count, active')
    .eq('business_id', business.id)
    .order('created_at', { ascending: false });
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Promo dan voucher</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Promo tanpa kode muncul sebagai pilihan di layar bayar. Voucher berkode diketik kasir. Diskon dihitung server dan tidak terkena batas diskon kasir.</p>
      </div>
      <PromoManager businessId={business.id} rows={(data ?? []) as unknown as PromoRow[]} />
    </>
  );
}
