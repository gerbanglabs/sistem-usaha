import type { Metadata } from 'next';
import MenuPublik, { type MenuData } from '@/components/MenuPublik';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Menu', robots: { index: false, follow: false } };

export default async function MenuPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ meja?: string }> }) {
  const { slug } = await params;
  const { meja } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc('public_menu', { p_slug: slug });
  const menu = (data ?? null) as MenuData | null;
  if (!menu) {
    return (
      <main className="mx-auto min-h-dvh w-full max-w-[480px] bg-kertas px-6 pt-24">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">Menu tidak ditemukan</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-redam">Kode QR ini sudah tidak berlaku atau menu sedang dimatikan. Silakan tanya pelayan.</p>
      </main>
    );
  }
  return <MenuPublik slug={slug} menu={menu} mejaAwal={(meja ?? '').slice(0, 20)} />;
}
