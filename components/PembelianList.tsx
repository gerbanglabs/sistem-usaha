'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { rp, selisihHari, tanggalWaktu, tglPendek } from '@/lib/format';
import { btnGreen, inputBigCls, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

export interface PembelianRow {
  id: string;
  number: string;
  total: number;
  paid: number;
  status: 'lunas' | 'hutang' | 'batal';
  due_date: string | null;
  created_at: string;
  supplier: string | null;
  purchase_items?: { id: string; name: string; qty: number; cost: number }[];
}
type Akun = 'tunai' | 'bank' | 'ewallet';

export default function PembelianList({ rows, timezone }: { rows: PembelianRow[]; timezone: string }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [sel, setSel] = useState<PembelianRow | null>(null);
  const [mode, setMode] = useState<'bayar' | 'batal' | 'retur'>('bayar');
  const [jumlah, setJumlah] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState('');
  const [akun, setAkun] = useState<Akun>('tunai');
  const [alasan, setAlasan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sisa = (r: PembelianRow) => Number(r.total) - Number(r.paid);
  const hutang = rows.filter((r) => r.status === 'hutang');
  const totalHutang = hutang.reduce((a, r) => a + sisa(r), 0);

  function buka(r: PembelianRow, m: 'bayar' | 'batal' | 'retur') {
    setSel(r);
    setJumlah({});
    setMode(m);
    setAmount(String(sisa(r)));
    setAkun('tunai');
    setAlasan('');
    setError(null);
  }

  async function kirim() {
    if (!sel) return;
    setBusy(true);
    setError(null);
    if (mode === 'retur') {
      const items = Object.entries(jumlah).map(([item_id, v]) => ({ item_id, qty: Number(v.replace(',', '.')) })).filter((i) => i.qty > 0);
      if (items.length === 0) { setBusy(false); return setError('Isi jumlah barang yang diretur.'); }
      const { data, error } = await supabase.rpc('return_purchase_items', { p_purchase: sel.id, p_items: items, p_reason: alasan, p_account: akun });
      setBusy(false);
      if (error) return setError(terjemahError(error));
      const u = Number((data as { uang_kembali?: number } | null)?.uang_kembali ?? 0);
      toast(u > 0 ? `Retur dicatat, uang kembali ${rp(u)}` : 'Retur dicatat, hutang berkurang');
      setSel(null);
      router.refresh();
      return;
    }
    const { error } =
      mode === 'bayar'
        ? await supabase.rpc('pay_payable', { p_purchase: sel.id, p_amount: Number(amount), p_account: akun })
        : await supabase.rpc('cancel_purchase', { p_purchase: sel.id, p_reason: alasan });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast(mode === 'bayar' ? `Pembayaran ${rp(amount)} dicatat` : 'Pembelian dibatalkan, stok dikembalikan');
    setSel(null);
    router.refresh();
  }

  if (rows.length === 0) {
    return <p className="rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada pembelian. Catat barang yang Anda beli dari pemasok agar stok dan hutang ikut terhitung.</p>;
  }

  return (
    <>
      {hutang.length > 0 && (
        <div className="mb-4 rounded-2xl bg-kuning-muda p-4">
          <p className="text-[13px] font-semibold text-[#6B4E00]">Hutang ke pemasok</p>
          <p className="num text-[26px] font-extrabold">{rp(totalHutang)}</p>
        </div>
      )}
      <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
        {rows.map((r) => {
          const d = r.status === 'hutang' && r.due_date ? selisihHari(r.due_date, timezone) : null;
          const telat = d !== null && d < 0;
          return (
            <div key={r.id} className="px-4 py-3.5">
              <div className="flex items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{r.supplier ?? 'Tanpa pemasok'}</span>
                  <span className="block text-[13px] text-redam">{r.number} · {tanggalWaktu(r.created_at, timezone)}</span>
                  {r.status === 'hutang' && r.due_date && (
                    <span className={`block text-[13px] font-semibold ${telat ? 'text-merah' : 'text-redam'}`}>
                      {telat ? `Lewat ${-d!} hari` : d === 0 ? 'Jatuh tempo hari ini' : `Jatuh tempo ${tglPendek(r.due_date)}`}
                    </span>
                  )}
                </span>
                <span className="text-right">
                  <span className={`num block font-extrabold ${r.status === 'batal' ? 'text-redam line-through' : ''}`}>{rp(r.total)}</span>
                  <span className={`block text-[12.5px] font-bold ${r.status === 'hutang' ? 'text-[#8A6400]' : r.status === 'batal' ? 'text-merah' : 'text-daun'}`}>
                    {r.status === 'hutang' ? `Sisa ${rp(sisa(r))}` : r.status === 'batal' ? 'Dibatalkan' : 'Lunas'}
                  </span>
                </span>
              </div>
              {r.status !== 'batal' && (
                <div className="mt-2 flex gap-4 text-[13px] font-bold">
                  {r.status === 'hutang' && <button type="button" onClick={() => buka(r, 'bayar')} className="text-biru">Bayar hutang</button>}
                  {(r.purchase_items?.length ?? 0) > 0 && <button type="button" onClick={() => buka(r, 'retur')} className="text-biru">Retur barang</button>}
                  {Number(r.paid) === 0 && <button type="button" onClick={() => buka(r, 'batal')} className="text-merah">Batalkan</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Sheet open={!!sel} title={sel ? (mode === 'bayar' ? `Bayar ${sel.supplier ?? sel.number}` : mode === 'retur' ? `Retur ${sel.number}` : `Batalkan ${sel.number}`) : ''} onClose={() => setSel(null)}>
        {sel && mode === 'bayar' && (
          <>
            <p className="mt-1 text-[14px] text-redam">{sel.number}, sisa hutang <b className="num text-tinta">{rp(sisa(sel))}</b></p>
            <label htmlFor="ph-jumlah" className={`${labelCls} mt-4`}>Jumlah dibayar</label>
            <input id="ph-jumlah" type="number" inputMode="numeric" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputBigCls} mt-1.5`} autoFocus />
            <p className={`${labelCls} mt-4`}>Dibayar dari</p>
            <div className="mt-2"><Seg items={[['tunai', 'Laci tunai'], ['bank', 'Bank'], ['ewallet', 'E-wallet']]} value={akun} onChange={setAkun} /></div>
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button type="button" disabled={busy || !Number(amount)} onClick={kirim} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Catat pembayaran'}</button>
          </>
        )}
        {sel && mode === 'retur' && (
          <>
            <p className="mt-1 text-[14px] text-redam">Isi jumlah barang yang dikembalikan ke pemasok. Stok berkurang, total pembelian turun, dan hutang ikut berkurang.</p>
            <div className="mt-3 space-y-2">
              {(sel.purchase_items ?? []).map((i) => (
                <div key={i.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 text-[14.5px] font-bold">{i.name} <span className="font-medium text-redam">(dibeli {Number(i.qty)})</span></span>
                  <input aria-label={`Retur ${i.name}`} inputMode="decimal" value={jumlah[i.id] ?? ''} onChange={(e) => setJumlah({ ...jumlah, [i.id]: e.target.value })} placeholder="0" className={`${inputCls} num w-24 text-center`} />
                </div>
              ))}
            </div>
            <label htmlFor="rb-alasan" className={`${labelCls} mt-4`}>Alasan retur</label>
            <input id="rb-alasan" value={alasan} onChange={(e) => setAlasan(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Contoh: barang rusak atau tidak segar" />
            <p className={`${labelCls} mt-4`}>Jika pemasok mengembalikan uang, masuk ke</p>
            <div className="mt-2"><Seg items={[['tunai', 'Laci tunai'], ['bank', 'Bank'], ['ewallet', 'E-wallet']]} value={akun} onChange={setAkun} /></div>
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button type="button" disabled={busy || alasan.trim().length < 3} onClick={kirim} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Catat retur'}</button>
          </>
        )}
        {sel && mode === 'batal' && (
          <>
            <p className="mt-1 text-[14px] text-redam">Stok barang yang dibeli dikurangi kembali. Hanya bisa bila belum ada pembayaran.</p>
            <label htmlFor="pb-alasan" className={`${labelCls} mt-4`}>Alasan pembatalan</label>
            <input id="pb-alasan" value={alasan} onChange={(e) => setAlasan(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Contoh: salah input jumlah" autoFocus />
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button type="button" disabled={busy || !alasan.trim()} onClick={kirim} className="mt-5 h-14 w-full rounded-2xl bg-merah text-[16px] font-extrabold text-white disabled:bg-[#B9C2D4]">{busy ? 'Membatalkan…' : 'Batalkan pembelian'}</button>
          </>
        )}
      </Sheet>
    </>
  );
}
