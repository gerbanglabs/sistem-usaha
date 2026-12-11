'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Icon from './Icon';
import { useToast } from './Toast';
import { angka, rp, waLink } from '@/lib/format';
import { btnLight, btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';
import CetakBT from './CetakBT';
import type { Baris } from '@/lib/escpos';

export default function StrukActions({
  saleId,
  text,
  phone,
  canCancel,
  returnItems = [],
  dok,
}: {
  saleId: string;
  text: string;
  phone: string | null;
  canCancel: boolean;
  returnItems?: { id: string; name: string; qty: number; price: number }[];
  dok?: Baris[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [kertas, setKertas] = useState<'a4' | '80' | '58'>('80');
  useEffect(() => {
    try { const v = localStorage.getItem('kertas'); if (v === 'a4' || v === '80' || v === '58') setKertas(v); } catch { /* abaikan */ }
  }, []);
  function cetak() {
    try { localStorage.setItem('kertas', kertas); } catch { /* abaikan */ }
    const st = document.createElement('style');
    st.textContent = kertas === 'a4' ? '@page{size:A4;margin:12mm}.print-area{max-width:90mm}' : `@page{size:${kertas}mm auto;margin:2mm}.print-area{width:${kertas === '58' ? 54 : 76}mm!important;font-size:${kertas === '58' ? 10 : 11}px!important;padding:0!important;border:0!important}`;
    document.head.appendChild(st);
    const bersih = () => { st.remove(); window.removeEventListener('afterprint', bersih); };
    window.addEventListener('afterprint', bersih);
    window.print();
  }

  const [rOpen, setROpen] = useState(false);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [rReason, setRReason] = useState('');
  const [rMethod, setRMethod] = useState<'tunai' | 'transfer' | 'qris'>('tunai');
  const [rKey] = useState(() => crypto.randomUUID());
  const pilih = returnItems.map((i) => ({ item_id: i.id, qty: Number(String(qty[i.id] ?? '').replace(',', '.')) })).filter((x) => x.qty > 0);
  const taksir = returnItems.reduce((a, i) => a + (Number(String(qty[i.id] ?? '').replace(',', '.')) > 0 ? i.price * Number(String(qty[i.id]).replace(',', '.')) : 0), 0);
  async function retur() {
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc('refund_sale_items', { p_sale: saleId, p_items: pilih, p_reason: rReason, p_method: rMethod, p_id: rKey });
    if (error) {
      setError(terjemahError(error));
      setBusy(false);
      return;
    }
    const r = data as { dikembalikan?: number } | null;
    toast(Number(r?.dikembalikan) > 0 ? `Retur dicatat. Kembalikan ${rp(Number(r?.dikembalikan))} ke pelanggan.` : 'Retur dicatat. Tagihan pelanggan ikut berkurang.');
    setROpen(false);
    setQty({});
    setRReason('');
    router.refresh();
    setBusy(false);
  }

  async function batal() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc('cancel_sale', { p_sale: saleId, p_reason: reason });
    if (error) {
      setError(terjemahError(error));
      setBusy(false);
      return;
    }
    toast('Transaksi dibatalkan. Stok dan kas sudah dikembalikan.');
    setOpen(false);
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="no-print">
      <div className="mt-6 grid grid-cols-2 gap-3">
        <a href={waLink(phone, text)} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-daun px-4 text-[14px] font-bold text-white">
          <Icon name="chat" />Kirim WhatsApp
        </a>
        <button type="button" onClick={cetak} className={btnLight}><Icon name="printer" />Cetak struk</button>
      </div>
      <div className="mt-2 flex items-center justify-end gap-2 text-[13px] text-redam">
        <label htmlFor="kertas">Kertas</label>
        <select id="kertas" value={kertas} onChange={(e) => setKertas(e.target.value as 'a4' | '80' | '58')} className="h-9 rounded-lg border border-garis bg-white px-2 text-tinta">
          <option value="80">Thermal 80 mm</option>
          <option value="58">Thermal 58 mm</option>
          <option value="a4">A4 / printer biasa</option>
        </select>
      </div>
      {dok && <CetakBT dok={dok} />}
      <Link href="/jual" className={`${btnPrimary} mt-3 flex items-center justify-center`}>Transaksi baru</Link>

      {canCancel && returnItems.length > 0 && (
        <div className="mt-6">
          {!rOpen ? (
            <button type="button" onClick={() => setROpen(true)} className="w-full text-center text-[14px] font-bold text-biru">Retur sebagian barang</button>
          ) : (
            <div className="rounded-2xl bg-white p-4">
              <p className="text-[15px] font-bold">Barang yang dikembalikan</p>
              <ul className="mt-2 divide-y divide-garis">
                {returnItems.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 text-[14px]"><span className="block truncate font-semibold">{i.name}</span><span className="text-redam">di nota: {angka(i.qty)} × {angka(i.price)}</span></span>
                    <input aria-label={`Jumlah retur ${i.name}`} inputMode="decimal" value={qty[i.id] ?? ''} onChange={(e) => setQty({ ...qty, [i.id]: e.target.value })} placeholder="0" className={`${inputCls} num w-20 text-right`} />
                  </li>
                ))}
              </ul>
              <label htmlFor="r-alasan" className={`${labelCls} mt-3 block`}>Alasan retur</label>
              <input id="r-alasan" value={rReason} onChange={(e) => setRReason(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Contoh: barang rusak" />
              <label htmlFor="r-cara" className={`${labelCls} mt-3 block`}>Uang dikembalikan lewat</label>
              <select id="r-cara" value={rMethod} onChange={(e) => setRMethod(e.target.value as 'tunai' | 'transfer' | 'qris')} className={`${inputCls} mt-1.5`}>
                <option value="tunai">Tunai</option><option value="transfer">Transfer</option><option value="qris">QRIS</option>
              </select>
              <p className="mt-2 text-[13px] text-redam">Perkiraan nilai barang: {rp(taksir)}. Nilai pasti dihitung ulang dengan potongan harga nota. Stok kembali, nota diperbarui, dan uang keluar tercatat di kas.</p>
              {error && <p role="alert" className={pesanError}>{error}</p>}
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy || pilih.length === 0 || rReason.trim().length < 3} onClick={retur} className={`${btnPrimary} flex-1`}>{busy ? 'Menyimpan…' : 'Catat retur'}</button>
                <button type="button" onClick={() => { setROpen(false); setError(null); }} className="h-12 rounded-xl bg-kertas px-4 text-[14px] font-bold">Tutup</button>
              </div>
            </div>
          )}
        </div>
      )}

      {canCancel && (
        <div className="mt-6">
          {!open ? (
            <button type="button" onClick={() => setOpen(true)} className="w-full text-center text-[14px] font-bold text-merah">Batalkan transaksi ini</button>
          ) : (
            <div className="rounded-2xl bg-white p-4">
              <label htmlFor="alasan" className={labelCls}>Alasan pembatalan</label>
              <input id="alasan" value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Contoh: salah input barang" autoFocus />
              <p className="mt-2 text-[13px] text-redam">Stok dikembalikan dan uang yang sudah masuk dicatat keluar. Nota tetap tersimpan sebagai riwayat.</p>
              {error && <p role="alert" className={pesanError}>{error}</p>}
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy || !reason.trim()} onClick={batal} className="h-12 flex-1 rounded-xl bg-merah text-[15px] font-bold text-white disabled:bg-[#B9C2D4]">
                  {busy ? 'Membatalkan…' : 'Batalkan transaksi'}
                </button>
                <button type="button" onClick={() => setOpen(false)} className="h-12 rounded-xl bg-kertas px-4 text-[14px] font-bold">Tutup</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
