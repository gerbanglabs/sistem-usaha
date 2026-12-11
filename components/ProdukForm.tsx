'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import ScanKamera from './ScanKamera';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';

export interface ProdukInit {
  id: string;
  name: string;
  price: number;
  cost: number;
  unit: string;
  track_stock: boolean;
  min_stock: number;
  barcode: string | null;
  active: boolean;
  category_id: string | null;
  bahan?: boolean;
  paket?: boolean;
}

const BARU = '__baru';

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex h-14 items-center justify-between rounded-xl border border-garis bg-white px-4">
      <span className="text-[15px] font-semibold">{label}</span>
      <span className="relative inline-block">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="block h-7 w-12 rounded-full bg-[#B9C2D4] peer-checked:bg-daun peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-biru" />
        <span className="absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export default function ProdukForm({
  businessId,
  itemL,
  defaultTrack,
  defaultUnit,
  categories,
  product,
  showBarcode,
}: {
  businessId: string;
  itemL: string;
  defaultTrack: boolean;
  defaultUnit: string;
  categories: { id: string; name: string }[];
  product?: ProdukInit;
  showBarcode: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const edit = !!product;

  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState(product ? String(Number(product.price)) : '');
  const [cost, setCost] = useState(product ? String(Number(product.cost)) : '');
  const [unit, setUnit] = useState(product?.unit ?? defaultUnit);
  const [bahan, setBahan] = useState(product?.bahan ?? false);
  const [paket, setPaket] = useState(product?.paket ?? false);
  const [track, setTrack] = useState(product?.track_stock ?? defaultTrack);
  const [minStock, setMinStock] = useState(product ? String(Number(product.min_stock)) : '');
  const [initStock, setInitStock] = useState('');
  const [catId, setCatId] = useState(product?.category_id ?? '');
  const [newCat, setNewCat] = useState('');
  const [barcode, setBarcode] = useState(product?.barcode ?? '');
  const [scan, setScan] = useState(false);
  const [active, setActive] = useState(product?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolveCategory(): Promise<string | null | undefined> {
    if (catId !== BARU) return catId || null;
    const nm = newCat.trim();
    if (!nm) return null;
    const { data, error } = await supabase.from('categories').insert({ business_id: businessId, name: nm }).select('id').single();
    if (data) return data.id as string;
    if (error?.code === '23505') {
      const { data: ex } = await supabase.from('categories').select('id').eq('business_id', businessId).eq('name', nm).single();
      return (ex?.id as string | undefined) ?? undefined;
    }
    return undefined;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const priceN = Number(price);
    const costN = Number(cost) || 0;
    if (!name.trim()) return setError('Isi nama dulu.');
    if (price.trim() === '' || !Number.isFinite(priceN) || priceN < 0) return setError('Isi harga jual dengan angka.');
    if (costN < 0) return setError('Harga modal tidak boleh negatif.');
    setBusy(true);

    const category_id = await resolveCategory();
    if (category_id === undefined) {
      setBusy(false);
      return setError('Kategori belum tersimpan. Coba lagi.');
    }

    const fields = {
      category_id,
      name: name.trim(),
      price: priceN,
      cost: costN,
      unit: unit.trim() || defaultUnit,
      track_stock: !paket && (track || bahan),
      min_stock: !paket && (track || bahan) ? Number(minStock) || 0 : 0,
      paket,
      barcode: barcode.trim() || null,
    };

    if (edit) {
      const { error } = await supabase.from('products').update({ ...fields, active }).eq('id', product!.id);
      if (error) {
        setBusy(false);
        return setError(error.code === '23505' ? 'Barcode itu sudah dipakai produk lain.' : /paket|isi|resep/i.test(error.message) ? error.message : 'Perubahan belum tersimpan. Coba lagi.');
      }
      toast('Perubahan disimpan');
    } else {
      const { data, error } = await supabase.from('products').insert({ business_id: businessId, ...fields, bahan, active: true }).select('id').single();
      if (error || !data) {
        setBusy(false);
        return setError(error?.code === '23505' ? 'Barcode itu sudah dipakai produk lain.' : 'Belum tersimpan. Coba lagi.');
      }
      const awal = Number(initStock) || 0;
      if (track && awal > 0) {
        const { error: e2 } = await supabase.rpc('adjust_stock', { p_product: data.id, p_kind: 'masuk', p_qty: awal, p_note: 'Stok awal' });
        if (e2) toast(`Tersimpan, tapi stok awal gagal dicatat: ${e2.message}`);
        else toast(`${name.trim()} disimpan`);
      } else toast(`${name.trim()} disimpan`);
    }
    router.push('/stok');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-5 pb-10">
      <div>
        <label htmlFor="fNama" className={labelCls}>Nama {itemL}</label>
        <input id="fNama" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={`${inputCls} mt-1.5`} placeholder="Contoh: Kopi sachet" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="fJual" className={labelCls}>Harga jual</label>
          <input id="fJual" type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
        </div>
        <div>
          <label htmlFor="fModal" className={labelCls}>Harga modal</label>
          <input id="fModal" type="number" inputMode="numeric" min={0} value={cost} onChange={(e) => setCost(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
        </div>
      </div>
      <p className="-mt-2 text-[13px] text-redam">Harga modal dipakai untuk menghitung laba. Hanya terlihat oleh pemilik dan admin di laporan.</p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="fKat" className={labelCls}>Kategori</label>
          <select id="fKat" value={catId} onChange={(e) => setCatId(e.target.value)} className={`${inputCls} mt-1.5`}>
            <option value="">Tanpa kategori</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value={BARU}>+ Kategori baru</option>
          </select>
        </div>
        <div>
          <label htmlFor="fSatuan" className={labelCls}>Satuan</label>
          <input id="fSatuan" value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} className={`${inputCls} mt-1.5`} placeholder="pcs" />
        </div>
      </div>
      {catId === BARU && (
        <input value={newCat} onChange={(e) => setNewCat(e.target.value)} maxLength={60} className={inputCls} placeholder="Nama kategori baru" aria-label="Nama kategori baru" />
      )}

      {edit ? (
        bahan && <p className="rounded-xl bg-white px-4 py-3 text-[14px] font-semibold text-redam">Bahan baku: tidak dijual langsung, dipakai di resep.</p>
      ) : (
        !paket && <Toggle checked={bahan} onChange={(v) => { setBahan(v); if (v) setTrack(true); }} label="Bahan baku (tidak dijual, dipakai di resep)" />
      )}
      {!bahan && <Toggle checked={paket} onChange={(v) => { setPaket(v); if (v) setTrack(false); }} label="Paket (gabungan beberapa barang)" />}
      {paket && <p className="rounded-xl bg-white px-4 py-3 text-[14px] font-semibold text-redam">{edit ? 'Isi paket diatur di bagian Isi paket di bawah.' : 'Simpan dulu, lalu atur isi paketnya di halaman barang.'} Paket tidak punya stok sendiri: saat terjual, stok tiap isinya berkurang.</p>}
      {!bahan && !paket && <Toggle checked={track} onChange={setTrack} label="Hitung stok barang ini" />}
      {!paket && (track || bahan) && (
        <div className="grid grid-cols-2 gap-3">
          {!edit && (
            <div>
              <label htmlFor="fStok" className={labelCls}>Stok awal</label>
              <input id="fStok" type="number" inputMode="decimal" min={0} value={initStock} onChange={(e) => setInitStock(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="0" />
            </div>
          )}
          <div className={edit ? 'col-span-2' : ''}>
            <label htmlFor="fMin" className={labelCls}>Ingatkan jika sisa</label>
            <input id="fMin" type="number" inputMode="decimal" min={0} value={minStock} onChange={(e) => setMinStock(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="5" />
          </div>
        </div>
      )}

      {showBarcode && (
        <div>
          <label htmlFor="fBar" className={labelCls}>Barcode (opsional)</label>
          <div className="mt-1.5 flex gap-2">
            <input id="fBar" value={barcode} onChange={(e) => setBarcode(e.target.value)} maxLength={64} className={`${inputCls} num min-w-0 flex-1`} placeholder="Ketik, pindai dengan alat, atau kamera" />
            <button type="button" onClick={() => setScan(true)} aria-label="Scan barcode dengan kamera" className="h-14 shrink-0 rounded-xl bg-white px-4 text-[14px] font-bold text-biru">Scan</button>
          </div>
          {scan && <ScanKamera onKode={(k) => { setBarcode(k.slice(0, 64)); setScan(false); }} onTutup={() => setScan(false)} />}
        </div>
      )}

      {edit && <Toggle checked={active} onChange={setActive} label="Tampilkan di kasir" />}
      {edit && !active && <p className="-mt-2 text-[13px] text-redam">{itemL[0].toUpperCase() + itemL.slice(1)} yang nonaktif tidak muncul di kasir, tapi riwayat penjualannya tetap tersimpan.</p>}

      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-2`}>
        {busy ? 'Menyimpan…' : edit ? 'Simpan perubahan' : `Simpan ${itemL}`}
      </button>
    </form>
  );
}
