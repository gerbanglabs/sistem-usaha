'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, rp } from '@/lib/format';
import { inputCls, labelCls, pesanError } from '@/lib/ui';

export type Bahan = { id: string; name: string; unit: string; price?: number };
export type BarisResep = { id: string; ingredient_id: string; qty: number };

export default function ProdukResep({ businessId, productId, resep, bahan, paket = false, hargaPaket = 0 }: { businessId: string; productId: string; resep: BarisResep[]; bahan: Bahan[]; paket?: boolean; hargaPaket?: number }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [ing, setIng] = useState('');
  const [qty, setQty] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const byId = new Map(bahan.map((b) => [b.id, b]));
  const sisa = bahan.filter((b) => !resep.some((r) => r.ingredient_id === b.id));

  async function tambah() {
    const q = Number(qty);
    if (!ing) { setError(paket ? 'Pilih barang isi paket dulu.' : 'Pilih bahan dulu.'); return; }
    if (!(q > 0)) { setError(paket ? 'Isi jumlah per paket, lebih dari nol.' : 'Isi takaran per porsi, lebih dari nol.'); return; }
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('recipe_items').insert({ business_id: businessId, product_id: productId, ingredient_id: ing, qty: q });
    setBusy(false);
    if (error) { setError(terjemahError(error, paket ? 'Isi paket belum tersimpan.' : 'Bahan belum tersimpan.')); return; }
    setIng('');
    setQty('');
    toast(paket ? 'Ditambahkan ke isi paket' : 'Bahan ditambahkan ke resep');
    router.refresh();
  }
  async function hapus(r: BarisResep) {
    const { error } = await supabase.from('recipe_items').delete().eq('id', r.id);
    if (error) setError(terjemahError(error)); else { toast(paket ? 'Dikeluarkan dari paket' : 'Bahan dihapus dari resep'); router.refresh(); }
  }

  return (
    <section aria-label={paket ? 'Isi paket' : 'Resep'} className="px-5 pb-8">
      <h2 className="text-[18px] font-extrabold">{paket ? 'Isi paket' : 'Resep'}</h2>
      {paket && <p className="mt-1 text-[14px] leading-relaxed text-redam">Barang apa saja yang ada dalam satu paket. Setiap paket terjual, stok tiap isi berkurang sesuai jumlahnya, dan modal paket dihitung dari modal isinya. Isi harus barang biasa yang stoknya dihitung.</p>}
      {!paket && <p className="mt-1 text-[14px] leading-relaxed text-redam">Takaran bahan per satu porsi. Setiap barang ini terjual, stok bahan berkurang otomatis dan modal dihitung dari harga bahan. Bahan dibuat lewat Tambah barang, dengan pilihan Bahan baku.</p>}
      {resep.length > 0 && (
        <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {resep.map((r) => {
            const b = byId.get(r.ingredient_id);
            return (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                <p className="min-w-0 flex-1 text-[15px] font-bold">{b?.name ?? 'Bahan nonaktif'}</p>
                <p className="num text-[14px] font-semibold text-redam">{angka(Number(r.qty))} {b?.unit ?? ''}</p>
                <button type="button" onClick={() => hapus(r)} aria-label={`Hapus ${b?.name ?? 'bahan'} dari ${paket ? 'paket' : 'resep'}`} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold text-merah">Hapus</button>
              </div>
            );
          })}
        </div>
      )}
      {paket && resep.length > 0 && (() => {
        const satuan = resep.reduce((a, r) => a + Number(r.qty) * Number(byId.get(r.ingredient_id)?.price ?? 0), 0);
        const hemat = satuan - hargaPaket;
        return (
          <p className="mt-2 text-[14px] leading-relaxed" data-hemat>
            Beli satuan: <b className="num">{rp(satuan)}</b> · Harga paket: <b className="num">{rp(hargaPaket)}</b>{' '}
            {hargaPaket > 0 && (hemat > 0 ? <span className="font-bold text-daun">Pelanggan hemat {rp(hemat)}</span> : hemat < 0 ? <span className="font-bold text-merah">Paket lebih mahal {rp(-hemat)} dari beli satuan</span> : <span className="text-redam">Sama dengan harga satuan</span>)}
          </p>
        );
      })()}
      <div className="mt-3 rounded-2xl bg-white p-4">
        {bahan.length === 0 && paket ? (
          <p className="text-[14px] text-redam">Belum ada barang yang bisa jadi isi. Isi paket harus barang biasa (bukan bahan baku atau paket) yang stoknya dihitung.</p>
        ) : bahan.length === 0 ? (
          <p className="text-[14px] text-redam">Belum ada bahan baku. Tambah barang baru dan aktifkan pilihan Bahan baku, mis. Susu (ml) atau Biji kopi (gram).</p>
        ) : (
          <>
            <label htmlFor="resep-bahan" className={labelCls}>{paket ? 'Barang isi paket' : 'Bahan'}</label>
            <select id="resep-bahan" value={ing} onChange={(e) => setIng(e.target.value)} className={`${inputCls} mt-1.5`}>
              <option value="">{paket ? 'Pilih barang' : 'Pilih bahan'}</option>
              {sisa.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <label htmlFor="resep-qty" className={`${labelCls} mt-3`}>{paket ? 'Jumlah per paket' : 'Takaran per porsi'}</label>
            <input id="resep-qty" type="number" inputMode="decimal" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="0" />
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button type="button" disabled={busy} onClick={tambah} className="mt-3 h-12 w-full rounded-xl bg-biru text-[15px] font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan…' : paket ? 'Tambah ke paket' : 'Tambah ke resep'}</button>
          </>
        )}
      </div>
    </section>
  );
}
