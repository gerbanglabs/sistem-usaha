import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import ProdukForm, { type ProdukInit } from '@/components/ProdukForm';
import StokAdjust from '@/components/StokAdjust';
import ProdukOpsi, { type Opsi } from '@/components/ProdukOpsi';
import ProdukResep, { type BarisResep, type Bahan } from '@/components/ProdukResep';
import ProdukGrosir, { type Tingkat, type Satuan } from '@/components/ProdukGrosir';
import ProdukBatch, { type Batch } from '@/components/ProdukBatch';
import Icon from '@/components/Icon';
import { getContext, bisaKelola, punyaIzin } from '@/lib/session';
import { BIZ } from '@/lib/biz';
import { angka, tanggalWaktu } from '@/lib/format';

export const metadata: Metadata = { title: 'Ubah' };

const KIND: Record<string, string> = {
  masuk: 'Stok masuk', keluar: 'Stok keluar', penyesuaian: 'Hitung ulang', jual: 'Terjual', batal: 'Nota dibatalkan',
};

export default async function ProdukEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, business, role, izin } = await getContext();
  const penuh = bisaKelola(role);
  if (!penuh && !punyaIzin(role, izin, 'stok')) redirect('/stok'); // izin stok: hanya penyesuaian stok dan riwayatnya
  const info = BIZ[business.type];

  const [prodRes, costRes, catRes, movRes, opsRes, resRes, bahanRes, tierRes, unitRes, lotRes] = await Promise.all([
    supabase.from('products').select('id, business_id, category_id, name, price, unit, track_stock, stock, min_stock, barcode, active, bahan, paket').eq('id', id).eq('business_id', business.id).maybeSingle(),
    supabase.rpc('product_costs', { p_business: business.id }),
    supabase.from('categories').select('id, name').eq('business_id', business.id).order('name'),
    supabase.from('stock_movements').select('id, kind, qty, balance_after, note, created_at').eq('product_id', id).order('created_at', { ascending: false }).limit(10),
    supabase.from('product_options').select('id, name, price_delta, active').eq('product_id', id).order('created_at'),
    supabase.from('recipe_items').select('id, ingredient_id, qty').eq('product_id', id),
    supabase.from('products').select('id, name, unit').eq('business_id', business.id).eq('bahan', true).eq('active', true).order('name'),
    supabase.from('price_tiers').select('id, min_qty, price').eq('product_id', id),
    supabase.from('product_units').select('id, name, factor, price, active').eq('product_id', id).order('created_at'),
    supabase.from('stock_lots').select('id, qty_left, expires_on, note').eq('product_id', id).gt('qty_left', 0).order('expires_on'),
  ]);
  const base = prodRes.data;
  if (!base) notFound();
  const cost = Number(((costRes.data as { id: string; cost: number }[] | null) ?? []).find((c) => c.id === id)?.cost ?? 0);
  const p = { ...base, cost };
  const komponen = p.paket
    ? (((await supabase.from('products').select('id, name, unit, price').eq('business_id', business.id).eq('bahan', false).eq('paket', false).eq('track_stock', true).eq('active', true).order('name').limit(500)).data ?? []) as Bahan[])
    : [];
  const moves = (movRes.data ?? []) as { id: string; kind: string; qty: number; balance_after: number; note: string | null; created_at: string }[];

  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/stok" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">{p.name}</h1>
      </div>

      {p.track_stock && <StokAdjust productId={p.id} stock={Number(p.stock)} unit={p.unit} />}

      {penuh && <ProdukForm
        businessId={business.id}
        itemL={info.itemL}
        defaultTrack={info.tracksStock}
        defaultUnit={info.unit}
        categories={catRes.data ?? []}
        product={p as ProdukInit}
        showBarcode={business.modules.includes('barcode')}
      />}

      {penuh && p.track_stock && <ProdukBatch productId={p.id} unit={p.unit} batch={(lotRes.data ?? []) as unknown as Batch[]} />}
      {penuh && !p.bahan && !p.paket && (
        <ProdukGrosir businessId={business.id} productId={p.id} unit={p.unit} harga={Number(p.price)} tingkat={(tierRes.data ?? []) as unknown as Tingkat[]} satuan={(unitRes.data ?? []) as unknown as Satuan[]} />
      )}
      {penuh && !p.bahan && (
        <ProdukResep businessId={business.id} productId={p.id} resep={(resRes.data ?? []) as unknown as BarisResep[]} bahan={p.paket ? komponen : ((bahanRes.data ?? []) as Bahan[])} paket={!!p.paket} hargaPaket={Number(p.price)} />
      )}
      {penuh && !p.bahan && <ProdukOpsi businessId={business.id} productId={p.id} opsi={(opsRes.data ?? []) as Opsi[]} />}

      {p.track_stock && (
        <section className="px-5 pb-10">
          <h2 className="text-[18px] font-extrabold">Riwayat stok</h2>
          {moves.length === 0 ? (
            <p className="mt-2 rounded-2xl bg-white p-4 text-[15px] text-redam">Belum ada pergerakan stok.</p>
          ) : (
            <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
              {moves.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold">{KIND[m.kind] ?? m.kind}</p>
                    <p className="truncate text-[13px] text-redam">{tanggalWaktu(m.created_at, business.timezone)}{m.note ? ` · ${m.note}` : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className={`num font-extrabold ${Number(m.qty) < 0 ? 'text-merah' : 'text-daun'}`}>{Number(m.qty) > 0 ? '+' : ''}{angka(m.qty)}</p>
                    <p className="num text-[12.5px] text-redam">sisa {angka(m.balance_after)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
