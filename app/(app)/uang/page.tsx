import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import SegLinks from '@/components/SegLinks';
import CatatUang from '@/components/CatatUang';
import PiutangList, { type PiutangRow } from '@/components/PiutangList';
import { getContext, bisaKelola } from '@/lib/session';
import { AKUN_LABEL } from '@/lib/biz';
import { rp, tanggalWaktu } from '@/lib/format';

export const metadata: Metadata = { title: 'Uang' };

const TABS: [string, string][] = [['piutang', 'Piutang'], ['kas', 'Kas'], ['riwayat', 'Catatan']];

export default async function UangPage({ searchParams }: { searchParams: Promise<{ tab?: string; catat?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as string) : 'piutang';
  const catat = sp.catat === 'masuk' || sp.catat === 'keluar' ? sp.catat : null;
  const { supabase, business, role } = await getContext();
  const bid = business.id;

  // dimulai sekarang agar berjalan bersamaan dengan query tab di bawah (tidak berurutan)
  const flowReq = Promise.resolve(supabase.rpc('rpt_cash_flow', { p_business: bid, p_period: 'bulan' }));

  let body: React.ReactNode = null;

  if (tab === 'piutang') {
    const { data } = await supabase
      .from('sales')
      .select('id, number, total, paid, due_date, customers(name, phone)')
      .eq('business_id', bid)
      .eq('status', 'tempo')
      .order('due_date', { ascending: true, nullsFirst: false });
    const rows: PiutangRow[] = ((data ?? []) as unknown as { id: string; number: string; total: number; paid: number; due_date: string | null; customers: { name: string; phone: string | null } | null }[]).map((r) => ({
      id: r.id, number: r.number, total: r.total, paid: r.paid, due_date: r.due_date,
      name: r.customers?.name ?? 'Tanpa nama', phone: r.customers?.phone ?? null,
    }));
    body = (
      <>
        {rows.length > 0 && <Link href="/uang/tagih" className="mb-3 flex h-12 items-center justify-center rounded-xl bg-white text-[14px] font-bold text-biru">Tagih semua pelanggan sekaligus</Link>}
        <PiutangList rows={rows} timezone={business.timezone} businessName={business.name} />
      </>
    );
  }

  if (tab === 'kas') {
    const [balRes, sesRes] = await Promise.all([
      supabase.rpc('rpt_cash_balance', { p_business: bid }),
      supabase.rpc('current_session', { p_business: bid }),
    ]);
    const bal = (balRes.data as { account: string; balance: number }[] | null) ?? [];
    const sesi = (sesRes.data as { expected_cash: number }[] | null)?.[0];
    const jumlah = bal.reduce((a, b) => a + Number(b.balance), 0);
    body = (
      <>
        <div className="nota px-5 pb-6 pt-5 text-[15px]">
          <div className="space-y-2.5">
            {bal.map((b) => (
              <div key={b.account} className="leader">
                <span>{AKUN_LABEL[b.account] ?? b.account}</span><i /><b className="num">{rp(b.balance)}</b>
              </div>
            ))}
          </div>
          <div className="leader mt-3 border-t-2 border-dashed border-garis pt-3"><span className="font-bold">Jumlah</span><i /><b className="num text-[18px]">{rp(jumlah)}</b></div>
        </div>
        <p className="mt-1 text-[13px] text-redam">Saldo dihitung dari semua catatan uang masuk dan keluar sejak usaha dibuat.</p>
        <Link href="/uang/tutup" className="mt-4 flex h-14 w-full items-center justify-center rounded-2xl bg-tinta text-[16px] font-extrabold text-white">
          {sesi ? 'Tutup kasir hari ini' : 'Buka kasir'}
        </Link>
      </>
    );
  }

  if (tab === 'riwayat') {
    const { data } = await supabase
      .from('cash_entries')
      .select('id, kind, account, category, amount, note, created_at')
      .eq('business_id', bid)
      .order('created_at', { ascending: false })
      .limit(40);
    const rows = (data ?? []) as { id: string; kind: string; account: string; category: string; amount: number; note: string | null; created_at: string }[];
    body = rows.length === 0 ? (
      <p className="rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada catatan uang.</p>
    ) : (
      <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">{r.category}</p>
              <p className="truncate text-[13px] text-redam">{tanggalWaktu(r.created_at, business.timezone)} · {AKUN_LABEL[r.account] ?? r.account}{r.note ? ` · ${r.note}` : ''}</p>
            </div>
            <p className={`num font-extrabold ${r.kind === 'masuk' ? 'text-daun' : 'text-merah'}`}>{r.kind === 'masuk' ? '+' : '−'} {rp(r.amount)}</p>
          </div>
        ))}
      </div>
    );
  }

  const flowRes = await flowReq;
  const flow = (flowRes.data as { masuk: number; keluar: number }[] | null)?.[0] ?? { masuk: 0, keluar: 0 };

  return (
    <>
      <PageHeader title="Uang" />
      <div className="px-5 pb-6">
        <CatatUang businessId={bid} masuk={Number(flow.masuk)} keluar={Number(flow.keluar)} initialOpen={catat} bisaKelola={bisaKelola(role)} />
        <div className="mt-5"><SegLinks items={TABS} value={tab} hrefFor={(k) => `/uang?tab=${k}`} /></div>
        <div className="mt-4">{body}</div>
      </div>
    </>
  );
}
