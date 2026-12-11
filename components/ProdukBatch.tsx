'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, tglPendek } from '@/lib/format';
import { inputCls, labelCls, pesanError } from '@/lib/ui';

export type Batch = { id: string; qty_left: number; expires_on: string; note: string | null };

export default function ProdukBatch({ productId, unit, batch }: { productId: string; unit: string; batch: Batch[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [qty, setQty] = useState('');
  const [tgl, setTgl] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function tambah() {
    const q = Math.round(Number(qty.replace(',', '.')) * 1000) / 1000;
    if (!(q > 0)) return setError('Isi jumlah batch, lebih dari nol.');
    if (!tgl) return setError('Isi tanggal kedaluwarsa.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('add_lot', { p_product: productId, p_qty: q, p_expires: tgl, p_note: note.trim() || null });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    setQty(''); setTgl(''); setNote('');
    toast('Batch dicatat');
    router.refresh();
  }
  async function hapus(b: Batch) {
    const { error } = await supabase.rpc('delete_lot', { p_lot: b.id });
    if (error) setError(terjemahError(error)); else { toast('Batch dihapus'); router.refresh(); }
  }

  return (
    <section aria-label="Kedaluwarsa" className="px-5 pb-8">
      <h2 className="text-[18px] font-extrabold">Tanggal kedaluwarsa</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-redam">Catat jumlah dan tanggal kedaluwarsa tiap batch. Beranda mengingatkan 7 hari sebelumnya. Penjualan mengurangi batch yang paling cepat kedaluwarsa. Ini pengingat, bukan pengganti hitung stok.</p>
      {batch.length > 0 && (
        <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {batch.map((b) => (
            <div key={b.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold">{tglPendek(b.expires_on)}</p>
                <p className="num text-[13px] text-redam">sisa {angka(b.qty_left)} {unit}{b.note ? ` · ${b.note}` : ''}</p>
              </div>
              <button type="button" onClick={() => hapus(b)} aria-label={`Hapus batch ${tglPendek(b.expires_on)}`} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold text-merah">Hapus</button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 rounded-2xl bg-white p-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="lot-qty" className={labelCls}>Jumlah ({unit})</label>
            <input id="lot-qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="0" />
          </div>
          <div>
            <label htmlFor="lot-tgl" className={labelCls}>Kedaluwarsa</label>
            <input id="lot-tgl" type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} className={`${inputCls} mt-1.5`} />
          </div>
        </div>
        <label htmlFor="lot-cat" className={`${labelCls} mt-3`}>Catatan (opsional)</label>
        <input id="lot-cat" value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Mis. kiriman 3 Des" />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={tambah} className="mt-3 h-12 w-full rounded-xl bg-biru text-[15px] font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan…' : 'Catat batch'}</button>
      </div>
    </section>
  );
}
