import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import SandiBaruForm from '@/components/SandiBaruForm';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Kata sandi baru' };

export default async function SandiBaruPage({ searchParams }: { searchParams: Promise<{ pulih?: string }> }) {
  const { pulih } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !user.email) redirect('/masuk');
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[440px] bg-kertas px-6 pb-10 pt-12">
      {!pulih && <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>}
      <div className="mt-4 grid h-14 w-14 place-items-center rounded-2xl bg-biru text-white"><Icon name="key" className="h-7 w-7" /></div>
      <h1 className="mt-6 text-[30px] font-extrabold leading-tight tracking-tight">{pulih ? 'Buat kata sandi baru' : 'Ganti kata sandi'}</h1>
      <p className="mt-2 max-w-[36ch] text-[15px] leading-relaxed text-redam">{user.email}</p>
      <SandiBaruForm email={user.email} pulih={pulih === '1'} />
    </main>
  );
}
