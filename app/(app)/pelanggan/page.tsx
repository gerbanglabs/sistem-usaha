import type { Metadata } from 'next';
import Link from 'next/link';
import PelangganList, { type PelangganRow } from '@/components/PelangganList';
import Icon from '@/components/Icon';
import { getContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Pelanggan' };

export default async function PelangganPage() {
  const { supabase, business } = await getContext();
  const [cRes, sRes, stRes] = await Promise.all([
    supabase.from('customers').select('id, name, phone, note').eq('business_id', business.id).order('name'),
    supabase.from('sales').select('customer_id, total, paid').eq('business_id', business.id).eq('status', 'tempo'),
    supabase.rpc('customer_stats', { p_business: business.id }),
  ]);
  const stat = new Map(((stRes.data ?? []) as { customer_id: string; trx: number; spent: number; last_at: string | null; points_earned: number; points_used: number }[]).map((x) => [x.customer_id, x]));
  const sekarang = Date.now();
  const owed = new Map<string, number>();
  ((sRes.data ?? []) as { customer_id: string | null; total: number; paid: number }[]).forEach((s) => {
    if (s.customer_id) owed.set(s.customer_id, (owed.get(s.customer_id) ?? 0) + Number(s.total) - Number(s.paid));
  });
  const rows: PelangganRow[] = ((cRes.data ?? []) as { id: string; name: string; phone: string | null; note: string | null }[]).map((c) => {
    const st = stat.get(c.id);
    return {
      ...c, piutang: owed.get(c.id) ?? 0, trx: Number(st?.trx ?? 0), spent: Number(st?.spent ?? 0),
      hariLalu: st?.last_at ? Math.max(0, Math.floor((sekarang - new Date(st.last_at).getTime()) / 86400000)) : null,
      poin: Math.max(0, Number(st?.points_earned ?? 0) - Number(st?.points_used ?? 0)),
    };
  });

  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">Pelanggan</h1>
      </div>
      <div className="px-5 pb-6"><PelangganList businessId={business.id} rows={rows} /></div>
    </>
  );
}
