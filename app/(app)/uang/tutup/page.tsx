import type { Metadata } from 'next';
import Link from 'next/link';
import TutupKasir, { type SesiAktif } from '@/components/TutupKasir';
import Icon from '@/components/Icon';
import { getContext } from '@/lib/session';
import { rp, tanggalWaktu } from '@/lib/format';

export const metadata: Metadata = { title: 'Kasir' };

export default async function TutupPage() {
  const { supabase, business } = await getContext();
  const [sesRes, histRes] = await Promise.all([
    supabase.rpc('current_session', { p_business: business.id }),
    supabase.from('cash_sessions').select('id, closed_at, expected_cash, counted_cash, diff').eq('business_id', business.id).not('closed_at', 'is', null).order('closed_at', { ascending: false }).limit(5),
  ]);
  const sesi = (sesRes.data as SesiAktif[] | null)?.[0] ?? null;
  const hist = (histRes.data ?? []) as { id: string; closed_at: string; diff: number }[];

  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/uang?tab=kas" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-3 text-[26px] font-extrabold tracking-tight">{sesi ? 'Tutup kasir' : 'Buka kasir'}</h1>
      </div>
      <TutupKasir businessId={business.id} sesi={sesi} />

      {hist.length > 0 && (
        <section className="px-5 pb-10">
          <h2 className="text-[18px] font-extrabold">Penutupan terakhir</h2>
          <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
            {hist.map((h) => (
              <div key={h.id} className="flex items-center justify-between px-4 py-3">
                <span className="text-[15px] font-semibold">{tanggalWaktu(h.closed_at, business.timezone)}</span>
                <span className={`num font-extrabold ${Number(h.diff) === 0 ? 'text-daun' : 'text-merah'}`}>{Number(h.diff) === 0 ? 'Pas' : `${Number(h.diff) > 0 ? '+' : '−'} ${rp(Math.abs(Number(h.diff)))}`}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
