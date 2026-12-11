'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { rp } from '@/lib/format';
import { inputCls, labelCls, pesanError } from '@/lib/ui';

export type BarangOpsi = { id: string; name: string; price: number; unit: string };
export type HargaKhusus = { id: string; product_id: string; price: number };

export default function HargaPelanggan({ businessId, customerId, barang, harga }: { businessId: string; customerId: string; barang: BarangOpsi[]; harga: HargaKhusus[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [pid, setPid] = useState('');
  const [nilai, setNilai] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const byId = new Map(barang.map((b) => [b.id, b]));
  const sisa = barang.filter((b) => !harga.some((h) => h.product_id === b.id));

  async function tambah() {
    if (!pid) return setError('Pilih barang dulu.');
    if (nilai === '' || !(Number(nilai) >= 0)) return setError('Isi harga khusus untuk pelanggan ini.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('customer_prices').insert({ business_id: businessId, customer_id: customerId, product_id: pid, price: Number(nilai) });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Belum tersimpan.'));
    setPid(''); setNilai('');
    toast('Harga khusus ditambahkan');
    router.refresh();
  }
  async function hapus(h: HargaKhusus) {
    const { error } = await supabase.from('customer_prices').delete().eq('id', h.id);
    if (error) setError(terjemahError(error)); else { toast('Harga khusus dihapus'); router.refresh(); }
  }

  return (
    <section aria-label="Harga khusus" className="mt-7">
      <h2 className="text-[17px] font-extrabold">Harga khusus pelanggan</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-redam">Saat pelanggan ini dipilih di kasir, barang di bawah memakai harga khusus, menggantikan harga normal dan harga bertingkat.</p>
      {harga.length > 0 && (
        <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {harga.map((h) => {
            const b = byId.get(h.product_id);
            return (
              <div key={h.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold">{b?.name ?? 'Barang'}</p>
                  <p className="num text-[13px] text-redam">normal {rp(b?.price ?? 0)}</p>
                </div>
                <p className="num text-[15px] font-extrabold">{rp(Number(h.price))}</p>
                <button type="button" aria-label={`Hapus harga khusus ${b?.name ?? ''}`} onClick={() => hapus(h)} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold text-merah">Hapus</button>
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-3 rounded-2xl bg-white p-4">
        <label htmlFor="hp-barang" className={labelCls}>Barang</label>
        <select id="hp-barang" value={pid} onChange={(e) => setPid(e.target.value)} className={`${inputCls} mt-1.5`}>
          <option value="">Pilih barang</option>
          {sisa.map((b) => <option key={b.id} value={b.id}>{b.name} ({rp(b.price)})</option>)}
        </select>
        <label htmlFor="hp-harga" className={`${labelCls} mt-3`}>Harga khusus per satuan</label>
        <input id="hp-harga" type="number" inputMode="numeric" min={0} value={nilai} onChange={(e) => setNilai(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={tambah} className="mt-3 h-12 w-full rounded-xl bg-biru text-[15px] font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan…' : 'Tambah harga khusus'}</button>
      </div>
    </section>
  );
}
