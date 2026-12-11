import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import TimManager, { type Anggota, type Undangan } from '@/components/TimManager';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Tim' };

export default async function TimPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const [mRes, iRes, izRes] = await Promise.all([
    supabase.rpc('list_members', { p_business: business.id }),
    supabase.rpc('list_invites', { p_business: business.id }),
    supabase.from('members').select('user_id, izin').eq('business_id', business.id),
  ]);
  const izinMap: Record<string, string[]> = {};
  for (const r of (izRes.data ?? []) as { user_id: string; izin: string[] | null }[]) izinMap[r.user_id] = r.izin ?? [];
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">Tim dan undangan</h1>
      </div>
      <div className="px-5 pb-8">
        <TimManager
          businessId={business.id}
          businessName={business.name}
          timezone={business.timezone}
          myRole={role}
          members={(mRes.data ?? []) as Anggota[]}
          invites={(iRes.data ?? []) as Undangan[]}
          izin={izinMap}
        />
      </div>
    </>
  );
}
