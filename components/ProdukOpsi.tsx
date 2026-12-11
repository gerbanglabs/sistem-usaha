'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { rp } from '@/lib/format';
import { inputCls, labelCls, pesanError } from '@/lib/ui';

export type Opsi = { id: string; name: string; price_delta: number; active: boolean };

export default function ProdukOpsi({ businessId, productId, opsi }: { businessId: string; productId: string; opsi: Opsi[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [name, setName] = useState('');
  const [delta, setDelta] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function tambah() {
    if (!name.trim()) { setError('Isi nama pilihan, mis. Ukuran L.'); return; }
    const d = Number(delta) || 0;
    if (d < 0) { setError('Harga tambahan tidak boleh minus.'); return; }
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('product_options').insert({ business_id: businessId, product_id: productId, name: name.trim(), price_delta: d });
    setBusy(false);
    if (error) { setError(terjemahError(error, 'Pilihan belum tersimpan. Pastikan namanya belum dipakai.')); return; }
    setName('');
    setDelta('');
    toast('Pilihan ditambahkan');
    router.refresh();
  }
  async function aktif(o: Opsi) {
    const { error } = await supabase.from('product_options').update({ active: !o.active }).eq('id', o.id);
    if (error) setError(terjemahError(error)); else router.refresh();
  }
  async function hapus(o: Opsi) {
    const { error } = await supabase.from('product_options').delete().eq('id', o.id);
    if (error) setError(terjemahError(error)); else { toast(`${o.name} dihapus`); router.refresh(); }
  }

  return (
    <section aria-label="Varian dan tambahan" className="px-5 pb-8">
      <h2 className="text-[18px] font-extrabold">Varian dan tambahan</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-redam">Pilihan yang muncul di kasir saat barang ini dipilih, mis. Ukuran L +Rp3.000 atau Extra shot +Rp5.000. Stok tetap dipotong dari barang ini.</p>
      {opsi.length > 0 && (
        <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {opsi.map((o) => (
            <div key={o.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] font-bold ${o.active ? '' : 'text-redam line-through'}`}>{o.name}</p>
                <p className="num text-[13px] text-redam">+ {rp(Number(o.price_delta))}</p>
              </div>
              <button type="button" onClick={() => aktif(o)} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold">{o.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
              <button type="button" onClick={() => hapus(o)} aria-label={`Hapus ${o.name}`} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold text-merah">Hapus</button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 rounded-2xl bg-white p-4">
        <label htmlFor="opsi-nama" className={labelCls}>Nama pilihan</label>
        <input id="opsi-nama" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Ukuran L" />
        <label htmlFor="opsi-harga" className={`${labelCls} mt-3`}>Tambahan harga</label>
        <input id="opsi-harga" type="number" inputMode="numeric" min={0} value={delta} onChange={(e) => setDelta(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={tambah} className="mt-3 h-12 w-full rounded-xl bg-biru text-[15px] font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan…' : 'Tambah pilihan'}</button>
      </div>
    </section>
  );
}
