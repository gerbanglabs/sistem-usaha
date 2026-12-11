'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import { useToast } from './Toast';
import { angka } from '@/lib/format';
import { btnDark, inputBigCls, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

type Mode = 'masuk' | 'keluar' | 'hitung';

export default function StokAdjust({ productId, stock, unit }: { productId: string; stock: number; unit: string }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [mode, setMode] = useState<Mode>('masuk');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const n = Number(qty);
  const delta = mode === 'hitung' ? n - stock : mode === 'masuk' ? n : -n;
  const after = stock + delta;
  const valid = qty.trim() !== '' && Number.isFinite(n) && n >= 0 && (mode === 'hitung' ? true : n > 0);

  async function submit() {
    setError(null);
    if (mode === 'hitung' && delta === 0) {
      toast('Stok sudah sesuai, tidak ada yang diubah');
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc('adjust_stock', {
      p_product: productId,
      p_kind: mode === 'hitung' ? 'penyesuaian' : mode,
      p_qty: mode === 'hitung' ? delta : n,
      p_note: note || (mode === 'hitung' ? 'Hitung ulang stok' : null),
    });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast(`Stok sekarang ${angka(after)} ${unit}`);
    setQty('');
    setNote('');
    router.refresh();
  }

  return (
    <section className="mx-5 mb-6 rounded-2xl bg-white p-4">
      <h2 className="text-[17px] font-extrabold">Atur stok</h2>
      <p className="mt-0.5 text-[14px] text-redam">Sekarang <b className="num text-tinta">{angka(stock)} {unit}</b></p>
      <div className="mt-3">
        <Seg items={[['masuk', 'Masuk'], ['keluar', 'Keluar'], ['hitung', 'Hitung ulang']]} value={mode} onChange={(m) => { setMode(m); setQty(''); setError(null); }} />
      </div>

      <label htmlFor="qty" className={`${labelCls} mt-4`}>{mode === 'hitung' ? `Jumlah di rak (${unit})` : `Jumlah ${mode} (${unit})`}</label>
      <input id="qty" type="number" inputMode="decimal" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className={`${inputBigCls} mt-1.5`} placeholder="0" />
      {valid && delta !== 0 && (
        <p className="mt-2 text-[14px] text-redam">
          Stok menjadi <b className={`num ${after < 0 ? 'text-merah' : 'text-tinta'}`}>{angka(after)} {unit}</b> ({delta > 0 ? '+' : ''}{angka(delta)})
        </p>
      )}
      <label htmlFor="note" className={`${labelCls} mt-4`}>Catatan (opsional)</label>
      <input id="note" value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1.5`} placeholder={mode === 'masuk' ? 'Contoh: beli dari supplier' : mode === 'keluar' ? 'Contoh: rusak, kedaluwarsa' : 'Contoh: hitung akhir bulan'} />

      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="button" disabled={!valid || busy} onClick={submit} className={`${btnDark} mt-4`}>
        {busy ? 'Menyimpan…' : 'Simpan perubahan stok'}
      </button>
    </section>
  );
}
