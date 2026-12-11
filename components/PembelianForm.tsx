'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import { useToast } from './Toast';
import { rp } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

export interface ProdukBeli { id: string; name: string; unit: string; cost: number }
export interface Pemasok { id: string; name: string }
type Akun = 'tunai' | 'bank' | 'ewallet';
interface Baris { key: number; pid: string; qty: string; cost: string }

let urut = 1;
const barisBaru = (): Baris => ({ key: urut++, pid: '', qty: '', cost: '' });

export default function PembelianForm({ businessId, products, suppliers }: { businessId: string; products: ProdukBeli[]; suppliers: Pemasok[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [pemasok, setPemasok] = useState('');
  const [pemasokBaru, setPemasokBaru] = useState('');
  const [rows, setRows] = useState<Baris[]>(() => [barisBaru()]);
  const [cara, setCara] = useState<'lunas' | 'hutang'>('lunas');
  const [dimuka, setDimuka] = useState('');
  const [akun, setAkun] = useState<Akun>('tunai');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kunci idempoten: kirim ulang setelah sinyal putus tidak membuat pembelian ganda
  const attempt = useRef<{ sig: string; key: string } | null>(null);
  const supplierDibuat = useRef<string | null>(null);

  const byId = new Map(products.map((p) => [p.id, p]));
  const total = rows.reduce((a, r) => a + (Number(r.qty) || 0) * (Number(r.cost) || 0), 0);
  const bayar = cara === 'lunas' ? total : Math.min(Number(dimuka) || 0, total);

  function ubah(key: number, patch: Partial<Baris>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const isi = rows.filter((r) => r.pid || r.qty || r.cost);
    if (isi.length === 0) return setError('Tambahkan minimal satu barang.');
    for (const r of isi) {
      if (!r.pid) return setError('Pilih barang di setiap baris.');
      if (!(Number(r.qty) > 0)) return setError('Jumlah beli harus lebih dari nol.');
      if (r.cost === '' || Number(r.cost) < 0) return setError('Isi harga beli per satuan.');
    }
    if (new Set(isi.map((r) => r.pid)).size !== isi.length) return setError('Ada barang yang muncul dua kali. Gabungkan jumlahnya.');
    const adaHutang = bayar < total;
    if (adaHutang && !pemasok) return setError('Pilih pemasok untuk pembelian yang belum lunas.');
    if (pemasok === '__baru' && !pemasokBaru.trim()) return setError('Isi nama pemasok baru.');

    setBusy(true);
    let supplierId: string | null = pemasok && pemasok !== '__baru' ? pemasok : null;
    if (pemasok === '__baru') {
      if (!supplierDibuat.current) {
        const { data, error } = await supabase.from('suppliers').insert({ business_id: businessId, name: pemasokBaru.trim() }).select('id').single();
        if (error || !data) {
          setBusy(false);
          return setError(terjemahError(error, 'Pemasok baru belum tersimpan. Coba lagi.'));
        }
        supplierDibuat.current = data.id as string;
      }
      supplierId = supplierDibuat.current;
    }

    const payload = {
      p_business: businessId,
      p_items: isi.map((r) => ({ product_id: r.pid, qty: Number(r.qty), cost: Number(r.cost) })),
      p_supplier: supplierId,
      p_paid: bayar,
      p_account: akun,
      p_due: adaHutang && due ? due : null,
      p_note: note.trim() || null,
    };
    const sig = JSON.stringify(payload);
    if (attempt.current?.sig !== sig) attempt.current = { sig, key: uuid() };
    const { error } = await supabase.rpc('create_purchase', { ...payload, p_id: attempt.current.key });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast(adaHutang ? 'Pembelian dicatat. Sisanya masuk hutang.' : 'Pembelian dicatat. Stok bertambah.');
    router.replace('/pembelian');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label htmlFor="pemasok" className={labelCls}>Pemasok</label>
        <select id="pemasok" value={pemasok} onChange={(e) => setPemasok(e.target.value)} className={`${inputCls} mt-1.5`}>
          <option value="">Tanpa pemasok (beli langsung)</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value="__baru">+ Pemasok baru</option>
        </select>
        {pemasok === '__baru' && (
          <input value={pemasokBaru} onChange={(e) => setPemasokBaru(e.target.value)} maxLength={100} aria-label="Nama pemasok baru" className={`${inputCls} mt-2`} placeholder="Nama pemasok" />
        )}
      </div>

      <div>
        <p className={labelCls}>Barang yang dibeli</p>
        <div className="mt-2 space-y-3">
          {rows.map((r, i) => (
            <div key={r.key} className="rounded-2xl bg-white p-3">
              <select
                aria-label={`Barang ${i + 1}`}
                value={r.pid}
                onChange={(e) => {
                  const p = byId.get(e.target.value);
                  ubah(r.key, { pid: e.target.value, cost: r.cost === '' && p ? String(p.cost) : r.cost });
                }}
                className={inputCls}
              >
                <option value="">Pilih barang</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input aria-label={`Jumlah ${i + 1}`} type="number" inputMode="decimal" min={0} value={r.qty} onChange={(e) => ubah(r.key, { qty: e.target.value })} className={`${inputCls} num`} placeholder={`Jumlah${byId.get(r.pid) ? ` (${byId.get(r.pid)!.unit})` : ''}`} />
                <input aria-label={`Harga beli ${i + 1}`} type="number" inputMode="numeric" min={0} value={r.cost} onChange={(e) => ubah(r.key, { cost: e.target.value })} className={`${inputCls} num`} placeholder="Harga beli satuan" />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[13px]">
                <span className="num text-redam">{rp((Number(r.qty) || 0) * (Number(r.cost) || 0))}</span>
                {rows.length > 1 && <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} className="font-bold text-merah">Hapus baris</button>}
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setRows((rs) => [...rs, barisBaru()])} className="mt-3 h-11 w-full rounded-xl bg-biru-muda text-[14px] font-bold text-biru">+ Tambah barang</button>
      </div>

      <div className="rounded-2xl bg-white p-4">
        <div className="flex items-baseline justify-between"><span className="text-[14px] font-semibold text-redam">Total pembelian</span><span className="num text-[24px] font-extrabold">{rp(total)}</span></div>
      </div>

      <div>
        <p className={labelCls}>Pembayaran</p>
        <div className="mt-2"><Seg items={[['lunas', 'Lunas sekarang'], ['hutang', 'Hutang / bayar sebagian']]} value={cara} onChange={setCara} /></div>
        {cara === 'hutang' && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dimuka" className="block text-[13px] font-semibold text-redam">Dibayar di muka</label>
              <input id="dimuka" type="number" inputMode="numeric" min={0} value={dimuka} onChange={(e) => setDimuka(e.target.value)} className={`${inputCls} num mt-1`} placeholder="0" />
            </div>
            <div>
              <label htmlFor="due" className="block text-[13px] font-semibold text-redam">Jatuh tempo</label>
              <input id="due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} mt-1`} />
            </div>
          </div>
        )}
        {bayar > 0 && (
          <div className="mt-3">
            <p className="text-[13px] font-semibold text-redam">Dibayar dari</p>
            <div className="mt-1.5"><Seg items={[['tunai', 'Laci tunai'], ['bank', 'Bank'], ['ewallet', 'E-wallet']]} value={akun} onChange={setAkun} /></div>
          </div>
        )}
      </div>

      <div>
        <label htmlFor="cat" className={labelCls}>Catatan (opsional)</label>
        <input id="cat" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={`${inputCls} mt-1.5`} placeholder="Contoh: nota pemasok no. 123" />
      </div>

      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Menyimpan…' : 'Simpan pembelian'}</button>
    </form>
  );
}
