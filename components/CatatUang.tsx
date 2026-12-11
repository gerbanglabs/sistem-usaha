'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Icon from './Icon';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { KATEGORI_KELUAR, KATEGORI_MASUK } from '@/lib/biz';
import { rp } from '@/lib/format';
import { inputBigCls, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

type Kind = 'masuk' | 'keluar';
type Akun = 'tunai' | 'bank' | 'ewallet';

export default function CatatUang({
  businessId,
  masuk,
  keluar,
  initialOpen,
  bisaKelola = true,
}: {
  businessId: string;
  masuk: number;
  keluar: number;
  initialOpen: Kind | null;
  bisaKelola?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [kind, setKind] = useState<Kind | null>(initialOpen);
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [akun, setAkun] = useState<Akun>('tunai');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(k: Kind) {
    setKind(k);
    setAmount('');
    setCat(null);
    setNote('');
    setAkun('tunai');
    setError(null);
  }

  async function save() {
    if (!kind) return;
    const n = Number(amount);
    if (!n || n <= 0) return setError('Isi jumlah uang dulu.');
    if (!cat) return setError('Pilih kategori dulu.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('record_cash', {
      p_business: businessId,
      p_kind: kind,
      p_account: akun,
      p_category: cat,
      p_amount: n,
      p_note: note.trim() || null,
    });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Belum tersimpan. Periksa internet lalu coba lagi.'));
    toast(`${kind === 'masuk' ? 'Uang masuk' : 'Uang keluar'} ${rp(n)} dicatat`);
    setKind(null);
    router.replace('/uang');
    router.refresh();
  }

  const khusus = ['Prive', 'Setoran modal']; // hanya pemilik dan admin
  const cats = (kind === 'masuk' ? KATEGORI_MASUK : KATEGORI_KELUAR).filter((c) => bisaKelola || !khusus.includes(c));

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => open('masuk')} className="rounded-2xl bg-daun-muda p-4 text-left">
          <span className="text-[13px] font-semibold text-[#14693F]">Uang masuk (30 hari)</span>
          <span className="num mt-1 block text-[20px] font-extrabold text-[#14693F]">{rp(masuk)}</span>
          <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-[#14693F]"><Icon name="plus" className="h-4 w-4" />Catat</span>
        </button>
        <button type="button" onClick={() => open('keluar')} className="rounded-2xl bg-merah-muda p-4 text-left">
          <span className="text-[13px] font-semibold text-[#A42A1E]">Uang keluar (30 hari)</span>
          <span className="num mt-1 block text-[20px] font-extrabold text-[#A42A1E]">{rp(keluar)}</span>
          <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-[#A42A1E]"><Icon name="plus" className="h-4 w-4" />Catat</span>
        </button>
      </div>

      <Sheet open={kind !== null} title={kind === 'masuk' ? 'Catat uang masuk' : 'Catat uang keluar'} onClose={() => setKind(null)}>
        <label htmlFor="cu-jumlah" className={`${labelCls} mt-4`}>Jumlah</label>
        <input id="cu-jumlah" type="number" inputMode="numeric" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputBigCls} mt-1.5`} placeholder="0" autoFocus />

        <p className={`${labelCls} mt-4`}>Kategori</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {cats.map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={`h-10 rounded-full px-4 text-[14px] font-bold ${cat === c ? 'bg-tinta text-white' : 'bg-white text-tinta'}`}>{c}</button>
          ))}
        </div>

        {kind === 'keluar' && cat === 'Prive' && <p className="mt-2 text-[13px] leading-relaxed text-redam">Prive: uang usaha yang Anda ambil untuk keperluan pribadi. Tidak dihitung sebagai biaya, jadi tidak mengurangi laba, tetapi mengurangi kas dan modal.</p>}
        {kind === 'masuk' && cat === 'Setoran modal' && <p className="mt-2 text-[13px] leading-relaxed text-redam">Uang pribadi yang Anda masukkan ke usaha. Bukan penjualan, jadi tidak menambah laba.</p>}

        <p className={`${labelCls} mt-4`}>Lewat mana</p>
        <div className="mt-2">
          <Seg items={[['tunai', 'Tunai'], ['bank', 'Bank'], ['ewallet', 'E-wallet']]} value={akun} onChange={setAkun} />
        </div>

        <label htmlFor="cu-note" className={`${labelCls} mt-4`}>Catatan</label>
        <input id="cu-note" value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Boleh dikosongkan" />

        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={save} className={`mt-5 h-14 w-full rounded-2xl text-[16px] font-extrabold text-white disabled:bg-[#B9C2D4] ${kind === 'masuk' ? 'bg-daun' : 'bg-merah'}`}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </button>
      </Sheet>
    </>
  );
}
