import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import MulaiForm from '@/components/MulaiForm';

export const metadata: Metadata = { title: 'Pengaturan awal' };

export default async function MulaiPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/masuk');
  const { data: m } = await supabase.from('members').select('business_id').eq('user_id', user.id).limit(1);
  if (m && m.length > 0) redirect('/');

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[520px] bg-kertas px-5 pb-10 pt-10">
      <MulaiForm />
      <p className="mt-8 text-center text-[14px] text-redam">
        Diundang bekerja di usaha lain? <Link href="/gabung" className="font-bold text-biru">Masukkan kode undangan</Link>
      </p>
    </main>
  );
}
