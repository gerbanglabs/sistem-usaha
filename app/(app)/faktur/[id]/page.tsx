import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CetakTombol from '@/components/CetakTombol';
import KirimForm from '@/components/KirimForm';
import { getContext } from '@/lib/session';
import { angka, rp, tanggalWaktu, tglPendek } from '@/lib/format';

export const metadata: Metadata = { title: 'Faktur' };

interface Item { id: string; name: string; qty: number; price: number; subtotal: number; note: string | null }

export default async function FakturPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ jenis?: string }> }) {
  const { id } = await params;
  const { jenis } = await searchParams;
  const jalan = jenis === 'jalan';
  const { supabase, business } = await getContext();
  const { data: logoRow } = await supabase.from('business_logo').select('data').eq('business_id', business.id).maybeSingle();
  const logo = (logoRow?.data as string | undefined) ?? null;
  const { data: sale } = await supabase
    .from('sales')
    .select('id, number, subtotal, discount, service, tax, total, paid, method, status, due_date, note, created_at, sale_items(id, name, qty, price, subtotal, note), customers(name, phone)')
    .eq('id', id)
    .eq('business_id', business.id)
    .maybeSingle();
  if (!sale) notFound();
  const { data: kirim } = await supabase.from('sale_shipping').select('address, courier, fee').eq('sale_id', id).maybeSingle();
  const ongkir = Number(kirim?.fee ?? 0);

  const items = (sale.sale_items ?? []) as unknown as Item[];
  const cust = sale.customers as unknown as { name: string; phone: string | null } | null;
  const total = Number(sale.total), paid = Number(sale.paid);
  const judul = jalan ? 'SURAT JALAN' : 'FAKTUR';
  const status = sale.status === 'batal' ? 'DIBATALKAN' : sale.status === 'tempo' ? 'BELUM LUNAS' : 'LUNAS';
  const th = 'border-b-2 border-tinta px-2 py-2 text-left text-[13px] font-bold';
  const td = 'border-b border-garis px-2 py-2 align-top text-[13.5px]';

  return (
    <div className="px-5 pb-10 pt-6">
      <div className="no-print mb-4 flex gap-2">
        <CetakTombol label={`Cetak ${jalan ? 'surat jalan' : 'faktur'}`} />
        <Link href={jalan ? `/faktur/${id}` : `/faktur/${id}?jenis=jalan`} className="flex h-12 flex-1 items-center justify-center rounded-xl bg-white text-[14px] font-bold text-biru">
          {jalan ? 'Lihat faktur' : 'Lihat surat jalan'}
        </Link>
      </div>

      {sale.status !== 'batal' && <KirimForm saleId={id} address={kirim?.address ?? null} courier={kirim?.courier ?? null} fee={ongkir} />}

      <article className="print-area rounded-2xl bg-white p-5 text-tinta" aria-label={judul}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="mb-1 max-h-14 w-auto" />
            )}
            <p className="text-[20px] font-extrabold">{business.name}</p>
            {business.address && <p className="text-[13.5px]">{business.address}</p>}
            {business.phone && <p className="text-[13.5px]">Telp {business.phone}</p>}
          </div>
          <div className="text-right">
            <p className="text-[22px] font-extrabold tracking-tight">{judul}</p>
            <p className="num text-[13.5px]">{sale.number}</p>
            <p className="text-[13.5px]">{tanggalWaktu(sale.created_at, business.timezone)}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 border-y border-garis py-3 text-[13.5px]">
          <div>
            <p className="font-bold text-redam">Kepada</p>
            <p className="font-bold">{cust?.name ?? 'Pelanggan umum'}</p>
            {cust?.phone && <p>{cust.phone}</p>}
            {kirim?.address && <p>Kirim ke: {kirim.address}</p>}
          </div>
          {!jalan && (
            <div className="text-right">
              <p className="font-bold text-redam">Status</p>
              <p className="font-bold">{status}</p>
              {sale.status === 'tempo' && sale.due_date && <p>Jatuh tempo {tglPendek(sale.due_date)}</p>}
            </div>
          )}
        </div>

        <table className="mt-4 w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Barang</th>
              <th className={`${th} text-right`}>Jumlah</th>
              {!jalan && <th className={`${th} text-right`}>Harga</th>}
              {!jalan && <th className={`${th} text-right`}>Subtotal</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className={td}>{i.name}{i.note && <span className="block text-redam">* {i.note}</span>}</td>
                <td className={`${td} num text-right`}>{angka(i.qty)}</td>
                {!jalan && <td className={`${td} num text-right`}>{rp(i.price)}</td>}
                {!jalan && <td className={`${td} num text-right`}>{rp(i.subtotal)}</td>}
              </tr>
            ))}
          </tbody>
        </table>

        {!jalan ? (
          <div className="ml-auto mt-4 w-full max-w-[280px] space-y-1 text-[14px]">
            <div className="flex justify-between"><span>Subtotal</span><span className="num">{rp(sale.subtotal)}</span></div>
            {Number(sale.discount) > 0 && <div className="flex justify-between"><span>Diskon</span><span className="num">− {rp(sale.discount)}</span></div>}
            {Number(sale.service) > 0 && <div className="flex justify-between"><span>Service</span><span className="num">{rp(sale.service)}</span></div>}
            {Number(sale.tax) > 0 && <div className="flex justify-between"><span>Pajak</span><span className="num">{rp(sale.tax)}</span></div>}
            <div className="flex justify-between border-t-2 border-tinta pt-1.5 text-[16px] font-extrabold"><span>Total</span><span className="num">{rp(total)}</span></div>
            {ongkir > 0 && (
              <>
                <div className="flex justify-between"><span>Ongkos kirim</span><span className="num">{rp(ongkir)}</span></div>
                <div className="flex justify-between font-extrabold"><span>Total dengan ongkir</span><span className="num">{rp(total + ongkir)}</span></div>
                <p className="text-[12px] text-redam">Ongkos kirim ditagih terpisah dari nota.</p>
              </>
            )}
            {sale.status === 'tempo' && (
              <>
                <div className="flex justify-between"><span>Dibayar</span><span className="num">{rp(paid)}</span></div>
                <div className="flex justify-between font-extrabold"><span>Sisa tagihan</span><span className="num">{rp(total - paid)}</span></div>
              </>
            )}
          </div>
        ) : (
          <p className="mt-4 text-[13.5px] text-redam">{kirim?.courier ? `Kurir: ${kirim.courier}. ` : ''}Total {angka(items.reduce((a, i) => a + Number(i.qty), 0))} barang. Mohon diperiksa saat diterima.</p>
        )}

        {sale.note && <p className="mt-4 text-[13.5px]"><b>Catatan:</b> {sale.note}</p>}
        {!jalan && business.receipt_footer && <p className="mt-3 text-[13.5px] text-redam">{business.receipt_footer}</p>}

        <div className="mt-10 grid grid-cols-2 gap-6 text-center text-[13.5px]">
          <div><p>{jalan ? 'Pengirim' : 'Hormat kami'}</p><div className="h-16" /><p className="border-t border-tinta pt-1">{business.name}</p></div>
          <div><p>Penerima</p><div className="h-16" /><p className="border-t border-tinta pt-1">{cust?.name ?? '(nama jelas)'}</p></div>
        </div>
      </article>
    </div>
  );
}
