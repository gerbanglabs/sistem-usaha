import BottomNav from '@/components/BottomNav';
import AntreanStatus from '@/components/AntreanStatus';
import LanggananBanner from '@/components/LanggananBanner';
import type { Langganan } from '@/lib/langganan';
import { getContext } from '@/lib/session';
import { BIZ } from '@/lib/biz';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { business, user, supabase, role } = await getContext();
  const { data: lg } = await supabase.rpc('my_subscription', { p_business: business.id });
  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[560px] bg-kertas pb-[92px]">
      <LanggananBanner l={(lg as Langganan | null) ?? null} bisaBayar={role === 'owner'} />
      <AntreanStatus userId={user.id} timezone={business.timezone} />
      {children}
      <BottomNav stokLabel={BIZ[business.type].navLabel} />
    </div>
  );
}
