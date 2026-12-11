'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, rp, tglPendek, waLink } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import { btnGreen, btnDark, inputCls, labelCls, pesanError } from '@/lib/ui';

type Item = { product_id: string; name: string; unit: string | null; qty: number; cost: number };
export type PORow = {
  id: string; number: string; supplier_id: string; items: Item[]; est_total: number; expected_on: string | null; note: string | null;
  status: 'buka' | 'diterima' | 'batal'; purchase_id: string | null; created_at: string; suppliers: { name: string; phone: string | null } | null;
};
type Pem = { id: string; name: string };
type Prod = { id: string; name: string; cost: number; unit: string | null };
const AKUN: [string, string][] = [['tunai', 'Tunai'], ['bank', 'Transfer'], ['ewallet', 'QRIS']];

export default function POManager({ rows, pemasok, produk, namaUsaha, businessId }: { rows: PORow[]; pemasok: Pem[]; produk: Prod[]; namaUsaha: string; businessId: string }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [baru, setBaru] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sup, setSup] = useState('');
  const [exp, setExp] = useState('');
  const [catatan, setCatatan] = useState('');
  const [baris, setBaris] = useState<{ pid: string; qty: string; cost: string }[]>([{ pid: '', qty: '1', cost: '' }]);
  const [kunci, setKunci] = useState(() => uuid());
  const [terima, setTerima] = useState<PORow | null>(null);
  const [rinci, setRinci] = useState<{ pid: string; qty: string; cost: string }[]>([]);
  const [bayar, setBayar] = useState('');
  const [akun, setAkun] = useState('tunai');
  const [due, setDue] = useState('');
  const [kunciTerima, setKunciTerima] = useState(() => uuid());
  const [batal, setBatal] = useState<PORow | null>(null);

  const num = (v: string) => Number(v.replace(',', '.')) || 0;
  const perkiraan = baris.reduce((s, b) => s + num(b.qty) * num(b.cost), 0);
  const totalTerima = rinci.reduce((s, b) => s + num(b.qty) * num(b.cost), 0);

  function pilihBarang(i: number, pid: string) {
    const p = produk.find((x) => x.id === pid);
    setBaris(baris.map((x, j) => (j === i ? { ...x, pid, cost: p && Number(p.cost) > 0 ? String(Number(p.cost)) : x.cost } : x)));
  }

  async function simpanBaru() {
    const items = baris.filter((b) => b.pid).map((b) => ({ product_id: b.pid, qty: num(b.qty), cost: num(b.cost) }));
    if (!sup) return setError('Pilih pemasok. Tambah pemasok baru lewat Catat pembelian bila belum ada.');
    if (items.length === 0) return setError('Pilih minimal satu barang.');
    if (items.some((i) => !(i.qty > 0))) return setError('Jumlah barang harus lebih dari nol.');
    if (new Set(items.map((i) => i.product_id)).size !== items.length) return setError('Ada barang yang dipilih dua kali. Gabungkan jumlahnya.');
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('create_po', { p_business: businessId, p_supplier: sup, p_items: items, p_expected: exp || null, p_note: catatan.trim() || null, p_id: kunci });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Pesanan belum tersimpan. Coba lagi.'));
    toast('Pesanan ke pemasok dibuat');
    setBaru(false); setSup(''); setExp(''); setCatatan(''); setBaris([{ pid: '', qty: '1', cost: '' }]); setKunci(uuid());
    router.refresh();
  }

  function bukaTerima(o: PORow) {
    setTerima(o); setError(null); setBayar(''); setAkun('tunai'); setDue(''); setKunciTerima(uuid());
    setRinci(o.items.map((i) => ({ pid: i.product_id, qty: String(i.qty), cost: String(i.cost) })));
  }

  async function simpanTerima() {
    if (!terima) return;
    const items = rinci.map((r) => ({ product_id: r.pid, qty: num(r.qty), cost: num(r.cost) }));
    if (items.every((i) => !(i.qty > 0))) return setError('Isi jumlah yang datang. Jika tidak ada yang datang, batalkan pesanan.');
    const paid = Math.min(num(bayar), totalTerima);
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('receive_po', { p_po: terima.id, p_items: items, p_paid: paid, p_account: akun, p_due: paid < totalTerima && due ? due : null, p_purchase_id: kunciTerima });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Penerimaan belum tersimpan.'));
    toast(paid < totalTerima ? 'Barang diterima. Sisanya masuk hutang.' : 'Barang diterima. Stok bertambah.');
    setTerima(null); router.refresh();
  }

  async function batalkan() {
    if (!batal) return;
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('cancel_po', { p_po: batal.id });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Pesanan belum dibatalkan.'));
    toast('Pesanan dibatalkan'); setBatal(null); router.refresh();
  }

  const teksWA = (o: PORow) => `Halo ${o.suppliers?.name ?? ''}, saya dari ${namaUsaha}. Mau pesan (${o.number}):\n` +
    o.items.map((i) => `- ${i.name}: ${angka(i.qty)}${i.unit ? ' ' + i.unit : ''}`).join('\n') +
    (o.expected_on ? `\nMohon dikirim paling lambat ${tglPendek(o.expected_on)}.` : '') + (o.note ? `\nCatatan: ${o.note}` : '') + '\nTerima kasih.';

  const buka = rows.filter((r) => r.status === 'buka');
  const tutup = rows.filter((r) => r.status !== 'buka');
  const kartu = (o: PORow) => (
    <div key={o.id} className="px-4 py-3.5" data-po={o.number}>
      <p className="text-[15px] font-bold">{o.number} · {o.suppliers?.name ?? 'Pemasok'}</p>
      <p className="text-[13px] text-redam">{o.items.map((i) => `${angka(i.qty)}${i.unit ? ' ' + i.unit : ''} ${i.name}`).join(', ')}</p>
      <p className="mt-0.5 text-[13px] text-redam">Perkiraan {rp(o.est_total)}{o.expected_on ? ` · tiba ${tglPendek(o.expected_on)}` : ''}</p>
      {o.note && <p className="text-[13px] text-redam">Catatan: {o.note}</p>}
      {o.status === 'buka' ? (
        <div className="mt-2 flex flex-wrap gap-4 text-[13px] font-bold">
          <button type="button" onClick={() => bukaTerima(o)} className="text-daun">Barang datang</button>
          <a href={waLink(o.suppliers?.phone, teksWA(o))} target="_blank" rel="noopener noreferrer" className="text-biru">Kirim lewat WhatsApp</a>
          <button type="button" onClick={() => { setBatal(o); setError(null); }} aria-label={`Batalkan ${o.number}`} className="text-merah">Batalkan</button>
        </div>
      ) : (
        <p className="mt-1 text-[13px] font-bold">{o.status === 'diterima' ? 'Sudah diterima' : 'Dibatalkan'}{o.status === 'diterima' && <> · <Link href="/pembelian" className="text-biru">Lihat pembelian</Link></>}</p>
      )}
    </div>
  );

  return (
    <div className="px-5 pb-8">
      <button type="button" onClick={() => { setBaru(true); setError(null); }} className="h-14 w-full rounded-2xl bg-biru text-[16px] font-extrabold text-white">Pesanan baru ke pemasok</button>
      <h2 className="mt-6 text-[17px] font-extrabold">Menunggu barang ({buka.length})</h2>
      {buka.length === 0 ? <p className="mt-2 rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada pesanan terbuka.</p>
        : <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">{buka.map(kartu)}</div>}
      {tutup.length > 0 && (<><h2 className="mt-6 text-[17px] font-extrabold">Sudah ditutup</h2><div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">{tutup.slice(0, 30).map(kartu)}</div></>)}

      <Sheet open={baru} title="Pesanan baru ke pemasok" onClose={() => setBaru(false)}>
        <label htmlFor="po-sup" className={`${labelCls} mt-2`}>Pemasok</label>
        <select id="po-sup" value={sup} onChange={(e) => setSup(e.target.value)} className={`${inputCls} mt-1.5`}>
          <option value="">— pilih pemasok —</option>
          {pemasok.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <p className={`${labelCls} mt-4`}>Barang</p>
        {baris.map((b, i) => (
          <div key={i} className="mt-2 grid grid-cols-[1fr_70px_96px] gap-2">
            <select aria-label={`Barang ${i + 1}`} value={b.pid} onChange={(e) => pilihBarang(i, e.target.value)} className={`${inputCls} min-w-0`}>
              <option value="">— pilih —</option>
              {produk.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input aria-label={`Jumlah barang ${i + 1}`} inputMode="decimal" value={b.qty} onChange={(e) => setBaris(baris.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} className={`${inputCls} num px-2`} />
            <input aria-label={`Harga beli ${i + 1}`} inputMode="numeric" value={b.cost} onChange={(e) => setBaris(baris.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} className={`${inputCls} num px-2`} placeholder="Harga" />
          </div>
        ))}
        <button type="button" onClick={() => setBaris([...baris, { pid: '', qty: '1', cost: '' }])} disabled={baris.length >= 100} className="mt-2 text-[14px] font-bold text-biru">Tambah barang</button>
        <p className="mt-3 text-[14px] text-redam">Perkiraan total: <b className="num text-tinta">{rp(perkiraan)}</b></p>
        <label htmlFor="po-exp" className={`${labelCls} mt-4`}>Perkiraan tiba (opsional)</label>
        <input id="po-exp" type="date" value={exp} onChange={(e) => setExp(e.target.value)} className={`${inputCls} mt-1.5`} />
        <label htmlFor="po-cat" className={`${labelCls} mt-4`}>Catatan (opsional)</label>
        <input id="po-cat" value={catatan} maxLength={300} onChange={(e) => setCatatan(e.target.value)} className={`${inputCls} mt-1.5`} />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={simpanBaru} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Simpan pesanan'}</button>
      </Sheet>

      <Sheet open={terima !== null} title={terima ? `Barang datang ${terima.number}` : ''} onClose={() => setTerima(null)}>
        {terima && (
          <>
            <p className="mt-2 text-[13px] text-redam">Ubah jumlah atau harga sesuai yang benar-benar datang. Jumlah 0 berarti barang itu tidak datang.</p>
            {terima.items.map((it, i) => (
              <div key={it.product_id} className="mt-3">
                <p className="text-[14px] font-bold">{it.name}</p>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input aria-label={`Datang ${it.name}`} inputMode="decimal" value={rinci[i]?.qty ?? ''} onChange={(e) => setRinci(rinci.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} className={`${inputCls} num`} />
                  <input aria-label={`Harga ${it.name}`} inputMode="numeric" value={rinci[i]?.cost ?? ''} onChange={(e) => setRinci(rinci.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} className={`${inputCls} num`} />
                </div>
              </div>
            ))}
            <p className="mt-4 text-[14px]">Total pembelian: <b className="num">{rp(totalTerima)}</b></p>
            <label htmlFor="po-bayar" className={`${labelCls} mt-3`}>Dibayar sekarang (kosongkan jika hutang)</label>
            <input id="po-bayar" type="number" inputMode="numeric" min={0} value={bayar} onChange={(e) => setBayar(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
            <div className="mt-2"><Seg items={AKUN} value={akun} onChange={setAkun} /></div>
            {num(bayar) < totalTerima && (
              <>
                <label htmlFor="po-due" className={`${labelCls} mt-3`}>Jatuh tempo hutang (opsional)</label>
                <input id="po-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} mt-1.5`} />
              </>
            )}
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button type="button" disabled={busy} onClick={simpanTerima} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Terima barang dan catat pembelian'}</button>
          </>
        )}
      </Sheet>

      <Sheet open={batal !== null} title={batal ? `Batalkan ${batal.number}` : ''} onClose={() => setBatal(null)}>
        <p className="mt-2 text-[14px]">Pesanan ini ditutup dan tidak bisa diterima lagi. Stok dan uang tidak berubah.</p>
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={batalkan} className={`${btnDark} mt-5`}>{busy ? 'Memproses…' : 'Batalkan pesanan'}</button>
      </Sheet>
    </div>
  );
}
