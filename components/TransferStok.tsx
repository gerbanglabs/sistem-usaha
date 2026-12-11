'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, tglPendek } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import { btnGreen, inputCls, labelCls, pesanError } from '@/lib/ui';

export type TfRow = { id: string; from_business: string; to_business: string; number: string; items: { name: string; unit: string; qty: number; dibuat_baru: boolean }[]; note: string | null; created_at: string };
type Usaha = { id: string; name: string };
type Prod = { id: string; name: string; stock: number; unit: string };

export default function TransferStok({ asal, tujuan, semua, produk, riwayat }: { asal: Usaha; tujuan: Usaha[]; semua: Usaha[]; produk: Prod[]; riwayat: TfRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [ke, setKe] = useState(tujuan.length === 1 ? tujuan[0].id : '');
  const [catatan, setCatatan] = useState('');
  const [baris, setBaris] = useState<{ pid: string; qty: string }[]>([{ pid: '', qty: '1' }]);
  const [kunci, setKunci] = useState(() => uuid());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nama = (id: string) => semua.find((u) => u.id === id)?.name ?? 'Cabang lain';
  const num = (v: string) => Number(v.replace(',', '.')) || 0;

  async function kirim() {
    const items = baris.filter((b) => b.pid).map((b) => ({ product_id: b.pid, qty: num(b.qty) }));
    if (!ke) return setError('Pilih cabang tujuan.');
    if (items.length === 0) return setError('Pilih minimal satu barang.');
    for (const it of items) {
      const p = produk.find((x) => x.id === it.product_id);
      if (!(it.qty > 0)) return setError('Jumlah barang harus lebih dari nol.');
      if (p && it.qty > Number(p.stock)) return setError(`Stok ${p.name} hanya ${angka(p.stock)}.`);
    }
    if (new Set(items.map((i) => i.product_id)).size !== items.length) return setError('Ada barang yang dipilih dua kali. Gabungkan jumlahnya.');
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('transfer_stock', { p_from: asal.id, p_to: ke, p_items: items, p_note: catatan.trim() || null, p_id: kunci });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Transfer belum tersimpan. Coba lagi.'));
    toast('Stok dipindahkan');
    setBaris([{ pid: '', qty: '1' }]); setCatatan(''); setKunci(uuid());
    router.refresh();
  }

  if (tujuan.length === 0) {
    return (
      <div className="px-5 pb-8">
        <p className="rounded-2xl bg-white p-5 text-[15px] leading-relaxed">Anda belum punya cabang lain. Tambah usaha baru (cabang) lewat pemilih usaha di halaman Lainnya, atau minta pemilik cabang lain menjadikan Anda admin. Setiap cabang adalah usaha tersendiri dengan stok, kas, dan langganannya sendiri.</p>
      </div>
    );
  }

  return (
    <div className="px-5 pb-8">
      <label htmlFor="tf-ke" className={labelCls}>Kirim ke cabang</label>
      <select id="tf-ke" value={ke} onChange={(e) => setKe(e.target.value)} className={`${inputCls} mt-1.5`}>
        <option value="">— pilih cabang —</option>
        {tujuan.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      <p className={`${labelCls} mt-4`}>Barang</p>
      {baris.map((b, i) => (
        <div key={i} className="mt-2 flex gap-2">
          <select aria-label={`Barang ${i + 1}`} value={b.pid} onChange={(e) => setBaris(baris.map((x, j) => (j === i ? { ...x, pid: e.target.value } : x)))} className={`${inputCls} min-w-0 flex-1`}>
            <option value="">— pilih barang —</option>
            {produk.map((p) => <option key={p.id} value={p.id}>{p.name} · stok {angka(p.stock)} {p.unit}</option>)}
          </select>
          <input aria-label={`Jumlah barang ${i + 1}`} inputMode="decimal" value={b.qty} onChange={(e) => setBaris(baris.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} className={`${inputCls} num w-20`} />
        </div>
      ))}
      <button type="button" onClick={() => setBaris([...baris, { pid: '', qty: '1' }])} disabled={baris.length >= 100} className="mt-2 text-[14px] font-bold text-biru">Tambah barang</button>
      <label htmlFor="tf-cat" className={`${labelCls} mt-4`}>Catatan (opsional)</label>
      <input id="tf-cat" value={catatan} maxLength={300} onChange={(e) => setCatatan(e.target.value)} className={`${inputCls} mt-1.5`} />
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="button" disabled={busy} onClick={kirim} className={`${btnGreen} mt-5`}>{busy ? 'Memindahkan…' : 'Pindahkan stok'}</button>

      <h2 className="mt-8 text-[17px] font-extrabold">Riwayat transfer</h2>
      {riwayat.length === 0 ? <p className="mt-2 rounded-2xl bg-white p-5 text-center text-[15px] text-redam">Belum ada transfer.</p> : (
        <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {riwayat.map((r) => (
            <div key={r.id} className="px-4 py-3" data-transfer={r.number}>
              <p className="text-[14px] font-bold">{r.number} · {r.from_business === asal.id ? `ke ${nama(r.to_business)}` : `dari ${nama(r.from_business)}`}</p>
              <p className="text-[13px] text-redam">{r.items.map((i) => `${angka(i.qty)} ${i.unit} ${i.name}`).join(', ')}</p>
              <p className="text-[12px] text-redam">{tglPendek(r.created_at)}{r.note ? ` · ${r.note}` : ''}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
