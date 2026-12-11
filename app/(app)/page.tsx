import Link from 'next/link';
import Icon, { type IconName } from '@/components/Icon';
import { getContext, bisaKelola } from '@/lib/session';
import { BIZ } from '@/lib/biz';
import { hariIni, initials, rp, selisihHari, angka } from '@/lib/format';

type Summary = { omzet: number; laba: number; trx: number; prev_omzet: number; piutang: number };
type Top = { item_name: string; total_qty: number; total_omzet: number };

export default async function BerandaPage() {
  const { supabase, business, user, role } = await getContext();
  const bid = business.id;
  const info = BIZ[business.type];

  const [sumRes, topRes, lowRes, dueRes, sesRes, expRes] = await Promise.all([
    supabase.rpc('rpt_summary', { p_business: bid, p_period: 'hari' }),
    supabase.rpc('rpt_top', { p_business: bid, p_period: 'hari', p_limit: 5 }),
    supabase.from('v_low_stock').select('id, name', { count: 'exact' }).eq('business_id', bid).order('stock').limit(3),
    supabase.from('sales').select('id, total, paid, due_date').eq('business_id', bid).eq('status', 'tempo'),
    supabase.rpc('current_session', { p_business: bid }),
    supabase.rpc('expiring_lots', { p_business: bid, p_days: 7 }),
  ]);

  const s: Summary = (sumRes.data as Summary[] | null)?.[0] ?? { omzet: 0, laba: 0, trx: 0, prev_omzet: 0, piutang: 0 };
  const top = (topRes.data as Top[] | null) ?? [];
  const lowCount = lowRes.count ?? 0;
  const lowNames = (lowRes.data ?? []).map((r) => r.name as string).join(', ');
  const overdue = ((dueRes.data ?? []) as { total: number; paid: number; due_date: string | null }[]).filter(
    (r) => r.due_date && selisihHari(r.due_date, business.timezone) < 0,
  );
  const overdueSum = overdue.reduce((a, r) => a + (Number(r.total) - Number(r.paid)), 0);
  const sesi = (sesRes.data as { expected_cash: number }[] | null)?.[0];

  const omzet = Number(s.omzet);
  const prev = Number(s.prev_omzet);
  const trend =
    omzet === 0
      ? 'Belum ada penjualan hari ini'
      : prev > 0
        ? `${omzet >= prev ? 'Naik' : 'Turun'} ${Math.abs(Math.round(((omzet - prev) / prev) * 100))}% dari kemarin`
        : 'Belum ada pembanding dari kemarin';

  const alerts: { href: string; icon: IconName; tone: string; title: string; sub: string }[] = [];
  if (!sesi) alerts.push({ href: '/uang/tutup', icon: 'wallet', tone: 'bg-biru-muda text-biru', title: 'Kasir belum dibuka', sub: 'Isi modal awal agar uang di laci bisa dicocokkan' });
  if (lowCount > 0) alerts.push({ href: '/stok?filter=menipis', icon: 'warn', tone: 'bg-merah-muda text-merah', title: `${lowCount} ${info.itemL} hampir habis`, sub: lowNames });
  const exp = (expRes.data ?? []) as { product_name: string; days_left: number }[];
  if (exp.length > 0) alerts.push({ href: '/stok', icon: 'clock', tone: 'bg-merah-muda text-merah', title: `${exp.length} batch hampir kedaluwarsa`, sub: exp.slice(0, 3).map((e) => `${e.product_name} (${e.days_left < 0 ? 'lewat' : e.days_left === 0 ? 'hari ini' : `${e.days_left} hari`})`).join(', ') });
  if (overdue.length > 0) alerts.push({ href: '/uang?tab=piutang', icon: 'clock', tone: 'bg-kuning-muda text-[#8A6400]', title: `${overdue.length} tagihan jatuh tempo`, sub: `Piutang ${rp(overdueSum)}` });

  const maxQty = Math.max(...top.map((t) => Number(t.total_qty)), 1);
  const ini = initials((user.email ?? '?').split('@')[0].replace(/[._-]+/g, ' '));

  return (
    <>
      <header className="flex items-center justify-between gap-3 px-5 pb-4 pt-6">
        <div>
          <p className="text-[13px] font-semibold text-redam">{hariIni(business.timezone)}</p>
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight">{business.name}</h1>
        </div>
        <Link href="/lainnya" aria-label="Akun dan pengaturan" className="grid h-11 w-11 place-items-center rounded-full bg-biru-muda text-[15px] font-extrabold text-biru">
          {ini}
        </Link>
      </header>

      <div className="px-5">
        <div className="nota px-5 pb-6 pt-5">
          <p className="text-[13px] font-semibold text-redam">Ringkasan hari ini</p>
          <p className="mt-1 text-[38px] font-extrabold leading-none tracking-tight num">
            <span className="stabilo">{rp(omzet)}</span>
          </p>
          <p className={`mt-1.5 text-[13px] font-semibold ${omzet > 0 && prev > 0 && omzet < prev ? 'text-merah' : 'text-daun'}`}>{trend}</p>
          <div className="mt-5 space-y-2.5 text-[15px]">
            <div className="leader"><span className="font-medium">Transaksi</span><i /><b className="num">{angka(s.trx)}</b></div>
            {bisaKelola(role) && <div className="leader"><span className="font-medium">Laba perkiraan</span><i /><b className="num">{rp(s.laba)}</b></div>}
            <div className="leader">
              <span className="font-medium">Uang tunai di laci</span><i />
              {sesi ? <b className="num">{rp(sesi.expected_cash)}</b> : <Link href="/uang/tutup" className="font-bold text-biru">Buka kasir</Link>}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-[1.35fr_1fr] gap-3">
          <Link href="/jual" className="row-span-2 flex min-h-[148px] flex-col justify-between rounded-3xl bg-biru p-4 text-white">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15"><Icon name="bag" /></span>
            <span>
              <span className="block text-[20px] font-extrabold leading-tight">Jual</span>
              <span className="mt-0.5 block text-[13px] font-medium text-white/75">Catat penjualan baru</span>
            </span>
          </Link>
          {bisaKelola(role) ? (
            <Link href="/produk/baru" className="flex min-h-[68px] items-center gap-3 rounded-2xl bg-white p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-biru-muda text-biru"><Icon name="plus" /></span>
              <span className="text-[14px] font-bold leading-tight">Tambah {info.itemL}</span>
            </Link>
          ) : (
            <Link href="/riwayat" className="flex min-h-[68px] items-center gap-3 rounded-2xl bg-white p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-biru-muda text-biru"><Icon name="list" /></span>
              <span className="text-[14px] font-bold leading-tight">Riwayat nota</span>
            </Link>
          )}
          <Link href="/uang?catat=masuk" className="flex min-h-[68px] items-center gap-3 rounded-2xl bg-white p-3.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-daun-muda text-daun"><Icon name="wallet" /></span>
            <span className="text-[14px] font-bold leading-tight">Catat uang</span>
          </Link>
        </div>

        <div className="mt-7 flex items-baseline justify-between"><h2 className="text-[18px] font-extrabold">Perlu ditindak</h2>{bisaKelola(role) && <Link href="/pengingat" className="text-[14px] font-bold text-biru">Kirim pengingat</Link>}</div>
        {alerts.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white px-4 py-4 text-[15px] text-redam">Semua aman. Tidak ada yang perlu ditindak sekarang.</p>
        ) : (
          <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
            {alerts.map((a) => (
              <Link key={a.title} href={a.href} className="flex items-center gap-3 px-4 py-3.5">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${a.tone}`}><Icon name={a.icon} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-snug">{a.title}</span>
                  <span className="block truncate text-[13px] text-redam">{a.sub}</span>
                </span>
                <span className="text-redam"><Icon name="next" className="h-5 w-5" /></span>
              </Link>
            ))}
          </div>
        )}

        <h2 className="mt-7 text-[18px] font-extrabold">Paling laku hari ini</h2>
        {top.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white px-4 py-4 text-[15px] text-redam">
            Belum ada penjualan hari ini. Tekan <b className="text-tinta">Jual</b> untuk mencatat yang pertama.
          </p>
        ) : (
          <div className="mt-2 space-y-3">
            {top.map((t, i) => (
              <div key={t.item_name}>
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="font-bold">{i + 1}. {t.item_name}</span>
                  <span className="num font-semibold text-redam">{angka(t.total_qty)} terjual</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-[#DCE2EE]">
                  <div className={`h-2 rounded-full ${i === 0 ? 'bg-biru' : 'bg-[#9DB1EA]'}`} style={{ width: `${(Number(t.total_qty) / maxQty) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
