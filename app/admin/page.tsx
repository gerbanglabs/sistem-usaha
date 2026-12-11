import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AdminPanel from '@/components/AdminPanel';

export const metadata: Metadata = { title: 'Pengelola', robots: { index: false, follow: false } };

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/masuk');
  const { data: admin } = await supabase.rpc('am_i_admin');
  if (admin !== true) notFound(); // jangan bocorkan bahwa halaman ini ada

  const [ov, pend, usaha, paket] = await Promise.all([
    supabase.rpc('admin_overview'),
    supabase.rpc('admin_list_payments', { p_status: 'pending', p_limit: 100 }),
    supabase.rpc('admin_list_businesses', { p_search: null, p_limit: 50 }),
    supabase.rpc('admin_list_plans'),
  ]);
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[760px] bg-kertas px-5 pb-16 pt-6">
      <Link href="/" className="text-[14px] font-bold text-biru">Kembali ke aplikasi</Link>
      <h1 className="mt-2 text-[26px] font-extrabold tracking-tight">Pengelola</h1>
      <p className="mb-5 text-[14px] text-redam">Hanya ringkasan langganan. Data penjualan setiap usaha tidak bisa dibuka dari sini.</p>
      <AdminPanel
        ringkasan={ov.data ?? {}}
        menunggu={pend.data ?? []}
        usaha={usaha.data ?? []}
        paket={paket.data ?? []}
      />
    </main>
  );
}
