import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import SalinTeks from '@/components/SalinTeks';
import { getContext, bisaKelola } from '@/lib/session';
import { angka, hariIni, rp, selisihHari, tglPendek, waLink } from '@/lib/format';

export const metadata: Metadata = { title: 'Pengingat' };

type Summary = { omzet: number; laba: number; trx: number; piutang: number };
type Menipis = { id: string; name: string; stock: number; min_stock: number; unit: string };
type Beli = { id: string; number: string; total: number; paid: number; due_date: string | null; suppliers: { name: string; phone: string | null } | null };

const tombolWa = 'inline-flex h-11 items-center justify-center rounded-xl bg-daun px-4 text-[14px] font-bold text-white';

export default async function PengingatPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const bid = business.id;
  const tz = business.timezone;
  const [sumRes, lowRes, tempoRes, beliRes, expRes] = await Promise.all([
    supabase.rpc('rpt_summary', { p_business: bid, p_period: 'hari' }),
    supabase.from('v_low_stock').select('id, name, stock, min_stock, unit').eq('business_id', bid).order('stock').limit(50),
    supabase.from('sales').select('id, total, paid, due_date').eq('business_id', bid).eq('status', 'tempo'),
    supabase.from('purchases').select('id, number, total, paid, due_date, suppliers(name, phone)').eq('business_id', bid).eq('status', 'hutang').order('due_date', { ascending: true, nullsFirst: false }),
    supabase.rpc('expiring_lots', { p_business: bid, p_days: 7 }),
  ]);
  const s: Summary = (sumRes.data as Summary[] | null)?.[0] ?? { omzet: 0, laba: 0, trx: 0, piutang: 0 };
  const rendah = (lowRes.data ?? []) as Menipis[];
  const tempo = ((tempoRes.data ?? []) as { total: number; paid: number; due_date: string | null }[]);
  const telat = tempo.filter((r) => r.due_date && selisihHari(r.due_date, tz) < 0);
  const telatSum = telat.reduce((a, r) => a + Number(r.total) - Number(r.paid), 0);
  const hutang = ((beliRes.data ?? []) as unknown as Beli[]).filter((b) => Number(b.total) - Number(b.paid) > 0);
  const hutangJatuh = hutang.filter((b) => b.due_date && selisihHari(b.due_date, tz) <= 3);
  const exp = (expRes.data ?? []) as { product_name: string; days_left: number; qty_left: number }[];

  const ringkasan = [
    `*${business.name}*, ringkasan ${hariIni(tz)}`,
    `Penjualan: ${rp(Number(s.omzet))} (${Number(s.trx)} transaksi)`,
    `Laba kotor: ${rp(Number(s.laba))}`,
    `Piutang berjalan: ${rp(Number(s.piutang))}${telat.length ? `, ${telat.length} tagihan lewat jatuh tempo (${rp(telatSum)})` : ''}`,
    rendah.length ? `Stok hampir habis (${rendah.length}): ${rendah.slice(0, 8).map((r) => r.name).join(', ')}${rendah.length > 8 ? ', dan lainnya' : ''}` : 'Stok aman',
    exp.length ? `Hampir kedaluwarsa: ${exp.slice(0, 5).map((e) => `${e.product_name} (${e.days_left} hari)`).join(', ')}` : '',
  ].filter(Boolean).join('\n');

  const belanja = rendah.length
    ? `Halo, kami dari ${business.name}. Mohon dikirim:\n${rendah.slice(0, 40).map((r) => `- ${r.name} (sisa ${angka(r.stock)} ${r.unit})`).join('\n')}\nTerima kasih.`
    : '';

  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Pengingat</h1>
        <p className="pb-3 text-[14px] leading-relaxed text-redam">Pesan WhatsApp yang sudah terisi. Tekan tombolnya, lalu pilih kontak dan kirim sendiri dari WhatsApp. Aplikasi tidak mengirim apa pun otomatis.</p>
      </div>

      <div className="space-y-5 px-5 pb-8">
        <section className="rounded-2xl bg-white p-4" aria-label="Ringkasan hari ini">
          <h2 className="text-[16px] font-extrabold">Ringkasan hari ini</h2>
          <pre className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-kertas p-3 font-sans text-[13.5px] leading-relaxed" data-testid="ringkasan">{ringkasan}</pre>
          <div className="mt-3 flex gap-2">
            <a href={waLink(null, ringkasan)} target="_blank" rel="noopener noreferrer" className={tombolWa}>Kirim lewat WhatsApp</a>
            <SalinTeks teks={ringkasan} />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4" aria-label="Tagihan pelanggan">
          <h2 className="text-[16px] font-extrabold">Tagihan pelanggan lewat jatuh tempo</h2>
          {telat.length === 0 ? (
            <p className="mt-2 text-[14px] text-redam">Tidak ada tagihan yang lewat jatuh tempo.</p>
          ) : (
            <>
              <p className="mt-2 text-[14px]"><b>{telat.length}</b> tagihan, total <b className="num">{rp(telatSum)}</b>.</p>
              <Link href="/uang/tagih" className="mt-3 flex h-11 items-center justify-center rounded-xl bg-biru-muda text-[14px] font-bold text-biru">Tagih lewat WhatsApp sekaligus</Link>
            </>
          )}
        </section>

        <section className="rounded-2xl bg-white p-4" aria-label="Stok hampir habis">
          <h2 className="text-[16px] font-extrabold">Daftar belanja (stok hampir habis)</h2>
          {rendah.length === 0 ? (
            <p className="mt-2 text-[14px] text-redam">Semua stok aman.</p>
          ) : (
            <>
              <ul className="mt-2 divide-y divide-garis text-[14px]">
                {rendah.slice(0, 40).map((r) => (
                  <li key={r.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 truncate font-semibold">{r.name}</span><span className="num shrink-0 text-redam">sisa {angka(r.stock)} {r.unit}</span></li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <a href={waLink(null, belanja)} target="_blank" rel="noopener noreferrer" className={tombolWa}>Kirim ke pemasok</a>
                <SalinTeks teks={belanja} />
              </div>
            </>
          )}
        </section>

        <section className="rounded-2xl bg-white p-4" aria-label="Hutang ke pemasok">
          <h2 className="text-[16px] font-extrabold">Hutang ke pemasok (jatuh tempo 3 hari ke depan)</h2>
          {hutangJatuh.length === 0 ? (
            <p className="mt-2 text-[14px] text-redam">Tidak ada hutang yang segera jatuh tempo.</p>
          ) : (
            <div className="mt-2 divide-y divide-garis">
              {hutangJatuh.map((b) => {
                const sisa = Number(b.total) - Number(b.paid);
                const d = selisihHari(b.due_date as string, tz);
                const pesan = `Halo ${b.suppliers?.name ?? ''}, kami dari ${business.name}. Mengenai pembelian ${b.number} (sisa ${rp(sisa)}, jatuh tempo ${tglPendek(b.due_date as string)}), kami akan segera menyelesaikan pembayaran. Terima kasih.`;
                return (
                  <div key={b.id} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">{b.suppliers?.name ?? 'Tanpa pemasok'}</span>
                      <span className={`block text-[13px] font-semibold ${d < 0 ? 'text-merah' : 'text-redam'}`}>{d < 0 ? `Lewat ${-d} hari` : d === 0 ? 'Jatuh tempo hari ini' : `Jatuh tempo ${tglPendek(b.due_date as string)}`} · {b.number}</span>
                    </span>
                    <span className="text-right">
                      <span className="num block font-extrabold">{rp(sisa)}</span>
                      {b.suppliers?.phone && <a href={waLink(b.suppliers.phone, pesan)} target="_blank" rel="noopener noreferrer" className="text-[13px] font-bold text-daun">WhatsApp</a>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <Link href="/pembelian" className="mt-3 block text-[14px] font-bold text-biru">Buka Pembelian dan hutang</Link>
        </section>
      </div>
    </>
  );
}
