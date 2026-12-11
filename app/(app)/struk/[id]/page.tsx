import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import StrukActions from '@/components/StrukActions';
import { getContext, punyaIzin } from '@/lib/session';
import { dokStruk } from '@/lib/dokstruk';
import { angka, rp, tanggalWaktu, tglPendek } from '@/lib/format';

export const metadata: Metadata = { title: 'Struk' };

interface Item { id: string; name: string; qty: number; price: number; subtotal: number; note: string | null }

export default async function StrukPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saldo?: string }> }) {
  const { id } = await params;
  const { saldo: saldoGagal } = await searchParams;
  const { supabase, business, role, izin } = await getContext();
  const { data: logoRow } = await supabase.from('business_logo').select('data').eq('business_id', business.id).maybeSingle();
  const logo = (logoRow?.data as string | undefined) ?? null;
  const { data: sale } = await supabase
    .from('sales')
    .select('id, number, subtotal, discount, service, tax, total, paid, received, method, status, due_date, cancel_reason, created_at, pay_split, promo_name, sale_items(id, name, qty, price, subtotal, note), customers(name, phone)')
    .eq('id', id)
    .eq('business_id', business.id)
    .maybeSingle();
  if (!sale) notFound();
  const { data: bayar } = await supabase.from('payments').select('method, amount').eq('sale_id', id).order('created_at');
  const { data: returs } = await supabase.from('sale_returns').select('id, created_at, reason, refund, items').eq('sale_id', id).order('created_at');

  const items = (sale.sale_items ?? []) as unknown as Item[];
  const customer = sale.customers as unknown as { name: string; phone: string | null } | null;
  const total = Number(sale.total);
  const paid = Number(sale.paid);
  const waktu = tanggalWaktu(sale.created_at, business.timezone);
  const stamp = sale.status === 'batal' ? { t: 'BATAL', c: 'batal' } : sale.status === 'tempo' ? { t: 'TEMPO', c: 'tempo' } : { t: 'LUNAS', c: '' };
  const sub =
    sale.status === 'batal' ? `Dibatalkan: ${sale.cancel_reason ?? '-'}`
    : sale.status === 'tempo' ? `Sisa tagihan ${rp(total - paid)}${customer ? ` untuk ${customer.name}` : ''}${sale.due_date ? `, jatuh tempo ${tglPendek(sale.due_date)}` : ''}.`
    : `Pembayaran ${rp(total)} diterima. Stok dan kas sudah diperbarui.`;

  // Teks struk untuk dibagikan lewat WhatsApp
  const teks = [
    business.name,
    business.address || null,
    business.phone ? `Telp ${business.phone}` : null,
    `Nota ${sale.number} · ${waktu}`,
    '',
    ...items.map((i) => `${i.name}${i.note ? ` (${i.note})` : ''}\n  ${angka(i.qty)} × ${angka(i.price)} = ${rp(i.subtotal)}`),
    '',
    Number(sale.discount) > 0 ? `Diskon: ${rp(sale.discount)}` : null,
    Number(sale.service) > 0 ? `Service: ${rp(sale.service)}` : null,
    Number(sale.tax) > 0 ? `Pajak: ${rp(sale.tax)}` : null,
    `TOTAL: ${rp(total)}`,
    sale.status === 'tempo' ? `Sisa tagihan: ${rp(total - paid)}` : null,
    '',
    business.receipt_footer || 'Terima kasih sudah berbelanja.',
  ].filter((l) => l !== null).join('\n');

  const dok = dokStruk({
    usaha: { nama: business.name, alamat: business.address || null, telp: business.phone || null, footer: business.receipt_footer || null },
    waktu, nomor: sale.number, pelanggan: customer?.name ?? null,
    items: items.map((i) => ({ name: i.name, note: i.note, qty: Number(i.qty), price: Number(i.price), subtotal: Number(i.subtotal) })),
    subtotal: Number(sale.subtotal), diskon: Number(sale.discount), promo: sale.promo_name ?? null, service: Number(sale.service), pajak: Number(sale.tax),
    total, dibayar: paid, status: sale.status, metode: String(sale.method), split: !!sale.pay_split,
    diterima: sale.received != null ? Number(sale.received) : null, bayar: (bayar ?? []).map((b) => ({ method: String(b.method), amount: Number(b.amount) })), retur: !!(returs && returs.length > 0),
  });

  const row = (l: string, r: string, bold = false) => (
    <div className={`flex justify-between gap-3 ${bold ? 'font-bold' : ''}`}><span>{l}</span><span>{r}</span></div>
  );

  return (
    <div className="px-5 pb-6 pt-8">
      <div className="no-print h-[64px] text-center"><span className={`stamp ${stamp.c}`}>{stamp.t}</span></div>
      <p className="no-print mt-3 text-center text-[15px] text-redam">{sub}</p>
      {saldoGagal === 'gagal' && <p role="status" className="no-print mx-auto mt-3 max-w-sm rounded-xl bg-kuning-muda px-4 py-3 text-center text-[13.5px] font-semibold text-[#6B4E00]">Nota tersimpan, tetapi saldo pelanggan belum terpakai. Nota tercatat sebagai piutang; pakai saldo lagi lewat pemilik atau admin.</p>}

      <div className="nota print-area mt-5 px-5 pb-7 pt-6 font-struk text-[13px] leading-[1.55] text-tinta">
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="mx-auto mb-1 max-h-16 w-auto" />
        )}
        <p className="text-center text-[15px] font-bold">{business.name}</p>
        {business.address && <p className="text-center">{business.address}</p>}
        {business.phone && <p className="text-center">Telp {business.phone}</p>}
        <p className="mt-3 border-t border-dashed border-[#9AA5BE] pt-2">{waktu}</p>
        <p>Nota {sale.number}{customer ? ` · ${customer.name}` : ''}</p>
        <div className="mt-2 space-y-1 border-t border-dashed border-[#9AA5BE] pt-2">
          {items.map((i) => (
            <div key={i.id}>
              <div>{i.name}</div>
              {i.note && <div className="pl-3 text-redam">* {i.note}</div>}
              {row(`  ${angka(i.qty)} × ${angka(i.price)}`, angka(i.subtotal))}
            </div>
          ))}
        </div>
        <div className="mt-2 space-y-0.5 border-t border-dashed border-[#9AA5BE] pt-2">
          {(Number(sale.discount) > 0 || Number(sale.service) > 0 || Number(sale.tax) > 0) && row('Subtotal', rp(sale.subtotal))}
          {Number(sale.discount) > 0 && row(sale.promo_name ? `Diskon (${sale.promo_name})` : 'Diskon', `− ${rp(sale.discount)}`)}
          {Number(sale.service) > 0 && row('Service', rp(sale.service))}
          {Number(sale.tax) > 0 && row('Pajak', rp(sale.tax))}
          {row('TOTAL', rp(total), true)}
          {sale.status === 'tempo'
            ? <>{row('Dibayar di muka', rp(paid))}{row('Sisa tagihan', rp(total - paid), true)}</>
            : sale.pay_split && bayar && bayar.length > 0
              ? <>{bayar.map((b, k) => <div key={k}>{row(String(b.method).toUpperCase(), rp(b.amount))}</div>)}{Number(sale.received) > total && row('Kembali', rp(Number(sale.received) - total))}</>
            : sale.method === 'tunai' && sale.received != null
              ? <>{row('Tunai', rp(sale.received))}{row('Kembali', rp(Number(sale.received) - total))}</>
              : row('Dibayar via', String(sale.method).toUpperCase())}
        </div>
        {returs && returs.length > 0 && sale.status !== 'batal' && <p className="mt-2 text-center">Nota sudah disesuaikan setelah retur.</p>}
        {sale.status === 'batal' && <p className="mt-3 text-center font-bold">DIBATALKAN</p>}
        <p className="mt-3 text-center">{business.receipt_footer || 'Simpan struk ini sebagai bukti.'}</p>
      </div>

      {returs && returs.length > 0 && (
        <section className="no-print mt-6 rounded-2xl bg-white p-4" aria-label="Riwayat retur">
          <h2 className="text-[15px] font-bold">Riwayat retur</h2>
          <ul className="mt-2 divide-y divide-garis text-[14px]">
            {returs.map((r) => (
              <li key={r.id} className="py-2">
                <p className="font-semibold">{(r.items as { nama: string; qty: number }[]).map((x) => `${x.nama} × ${angka(x.qty)}`).join(', ')}</p>
                <p className="text-redam">{tanggalWaktu(r.created_at, business.timezone)} · {r.reason}{Number(r.refund) > 0 ? ` · uang kembali ${rp(r.refund)}` : ' · mengurangi tagihan'}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <StrukActions saleId={sale.id} dok={dok} text={teks} phone={customer?.phone ?? null} canCancel={punyaIzin(role, izin, 'batal') && sale.status !== 'batal'} returnItems={items.map((i) => ({ id: i.id, name: i.name, qty: Number(i.qty), price: Number(i.price) }))} />
      {sale.status !== 'batal' && <Link href={`/faktur/${sale.id}`} className="no-print mt-4 block text-center text-[14px] font-bold text-biru">Cetak faktur atau surat jalan</Link>}
      <Link href="/riwayat" className="no-print mt-4 block text-center text-[14px] font-bold text-biru">Lihat semua nota</Link>
    </div>
  );
}
