import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import MenuQrAtur from '@/components/MenuQrAtur';
import { getContext, bisaKelola } from '@/lib/session';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = { title: 'Menu QR' };

export default async function MenuQrPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const [{ data: ms }, { data: prod }] = await Promise.all([
    supabase.from('menu_settings').select('slug, enabled, excluded, welcome, require_table').eq('business_id', business.id).maybeSingle(),
    supabase.from('products').select('id, name').eq('business_id', business.id).eq('active', true).eq('bahan', false).order('name').limit(500),
  ]);
  return (
    <>
      <div className="no-print px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Menu QR untuk pelanggan</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Pelanggan memindai QR, memilih menu, lalu mengirim pesanan tanpa membuat akun. Pesanan masuk ke antrean di layar Jual dan baru dipakai setelah kasir menerimanya. Pembayaran tetap di kasir.</p>
      </div>
      <MenuQrAtur
        businessId={business.id}
        namaUsaha={business.name}
        situs={BRAND.situs}
        awal={(ms ?? null) as { slug: string; enabled: boolean; excluded: string[]; welcome: string | null; require_table: boolean } | null}
        produk={(prod ?? []) as { id: string; name: string }[]}
      />
    </>
  );
}
