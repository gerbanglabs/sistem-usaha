'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, rp, tglPendek } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import { btnGreen, btnDark, inputCls, labelCls, pesanError } from '@/lib/ui';

type Item = { product_id: string; name: string; qty: number; price: number; unit_name?: string | null; note?: string | null };
export type OrderRow = {
  id: string; number: string; customer_id: string | null; customer_name: string | null; items: Item[];
  est_total: number; dp_amount: number; dp_account: 'tunai' | 'bank' | 'ewallet'; due_date: string | null; note: string | null;
  status: 'buka' | 'selesai' | 'batal'; sale_id: string | null; closed_note: string | null; created_at: string;
};
type Produk = { id: string; name: string; price: number };
type Pel = { id: string; name: string };
const AKUN: [OrderRow['dp_account'], string][] = [['tunai', 'Tunai'], ['bank', 'Transfer'], ['ewallet', 'QRIS']];
const namaAkun = (a: string) => AKUN.find((x) => x[0] === a)?.[1] ?? a;

export default function PesananDP({ businessId, timeZone, boleh_hangus, rows, produk, pelanggan }: {
  businessId: string; timeZone: string; boleh_hangus: boolean; rows: OrderRow[]; produk: Produk[]; pelanggan: Pel[];
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [baru, setBaru] = useState(false);
  const [aksi, setAksi] = useState<{ jenis: 'dp' | 'selesai' | 'batal'; o: OrderRow } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<{ sale_id: string; kembali: number } | null>(null);

  // form pesanan baru
  const [nama, setNama] = useState('');
  const [pel, setPel] = useState('');
  const [due, setDue] = useState('');
  const [catatan, setCatatan] = useState('');
  const [dp, setDp] = useState('');
  const [akun, setAkun] = useState<OrderRow['dp_account']>('tunai');
  const [baris, setBaris] = useState<{ pid: string; qty: string }[]>([{ pid: '', qty: '1' }]);
  const [kunci, setKunci] = useState(() => uuid());
  const harga = (pid: string) => produk.find((p) => p.id === pid)?.price ?? 0;
  const perkiraan = baris.reduce((s, b) => s + harga(b.pid) * (Number(b.qty.replace(',', '.')) || 0), 0);

  // form aksi
  const [nilai, setNilai] = useState('');
  const [akunAksi, setAkunAksi] = useState<OrderRow['dp_account']>('tunai');
  const [metode, setMetode] = useState<'tunai' | 'transfer' | 'qris'>('tunai');
  const [refund, setRefund] = useState<'ya' | 'tidak'>('ya');
  const [alasan, setAlasan] = useState('');
  const [kunciSelesai, setKunciSelesai] = useState(() => uuid());

  function bukaAksi(jenis: 'dp' | 'selesai' | 'batal', o: OrderRow) {
    setAksi({ jenis, o }); setError(null); setNilai(''); setAlasan(''); setRefund('ya'); setMetode('tunai'); setHasil(null);
    setAkunAksi(o.dp_amount > 0 ? o.dp_account : 'tunai'); setKunciSelesai(uuid());
  }

  async function simpanBaru() {
    const items = baris.filter((b) => b.pid).map((b) => ({ product_id: b.pid, qty: Number(b.qty.replace(',', '.')) }));
    if (items.length === 0) return setError('Pilih minimal satu barang.');
    if (items.some((i) => !(i.qty > 0))) return setError('Jumlah barang harus lebih dari nol.');
    if (!pel && !nama.trim()) return setError('Isi nama pelanggan atau pilih dari daftar.');
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('create_order', {
      p_business: businessId, p_customer: pel || null, p_name: nama.trim() || null, p_items: items,
      p_due: due || null, p_dp: Number(dp) || 0, p_account: akun, p_note: catatan.trim() || null, p_id: kunci,
    });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Pesanan belum tersimpan. Coba lagi.'));
    toast('Pesanan dicatat');
    setBaru(false); setNama(''); setPel(''); setDue(''); setCatatan(''); setDp(''); setAkun('tunai'); setBaris([{ pid: '', qty: '1' }]); setKunci(uuid());
    router.refresh();
  }

  async function jalankan() {
    if (!aksi) return;
    const { jenis, o } = aksi;
    setBusy(true); setError(null);
    if (jenis === 'dp') {
      const v = Number(nilai);
      if (!(v > 0)) { setBusy(false); return setError('Isi jumlah DP, lebih dari nol.'); }
      const { error } = await supabase.rpc('add_order_dp', { p_order: o.id, p_amount: v, p_account: akunAksi });
      setBusy(false);
      if (error) return setError(terjemahError(error, 'DP belum tersimpan.'));
      toast('DP ditambahkan'); setAksi(null); router.refresh();
    } else if (jenis === 'batal') {
      const { error } = await supabase.rpc('cancel_order', { p_order: o.id, p_refund: o.dp_amount > 0 ? refund === 'ya' : true, p_reason: alasan.trim() || null });
      setBusy(false);
      if (error) return setError(terjemahError(error, 'Pesanan belum dibatalkan.'));
      toast('Pesanan dibatalkan'); setAksi(null); router.refresh();
    } else {
      const { data, error } = await supabase.rpc('complete_order', {
        p_order: o.id, p_method: metode, p_received: metode === 'tunai' && nilai !== '' ? Number(nilai) : null, p_discount: 0, p_note: null, p_sale_id: kunciSelesai,
      });
      setBusy(false);
      if (error) return setError(terjemahError(error, 'Pesanan belum bisa diselesaikan.'));
      const r = data as { sale_id: string; kembalikan_ke_pelanggan?: number };
      setHasil({ sale_id: r.sale_id, kembali: Number(r.kembalikan_ke_pelanggan ?? 0) });
      toast('Pesanan selesai, nota dibuat'); router.refresh();
    }
  }

  const buka = rows.filter((r) => r.status === 'buka');
  const tutup = rows.filter((r) => r.status !== 'buka');
  const kartu = (o: OrderRow) => {
    const sisa = Math.max(Number(o.est_total) - Number(o.dp_amount), 0);
    const pelNama = o.customer_name || pelanggan.find((p) => p.id === o.customer_id)?.name || 'Pelanggan';
    return (
      <div key={o.id} className="px-4 py-3.5" data-pesanan={o.number}>
        <p className="text-[15px] font-bold">{o.number} · {pelNama}</p>
        <p className="text-[13px] text-redam">{o.items.map((i) => `${angka(i.qty)}× ${i.name}`).join(', ')}</p>
        <p className="mt-0.5 text-[13px] text-redam">
          Perkiraan {rp(o.est_total)} · DP {rp(o.dp_amount)}{o.dp_amount > 0 ? ` (${namaAkun(o.dp_account)})` : ''}
          {o.status === 'buka' ? ` · sisa ± ${rp(sisa)}` : ''}{o.due_date ? ` · ambil ${tglPendek(o.due_date)}` : ''}
        </p>
        {o.note && <p className="text-[13px] text-redam">Catatan: {o.note}</p>}
        {o.status === 'buka' ? (
          <div className="mt-2 flex flex-wrap gap-4 text-[13px] font-bold">
            <button type="button" onClick={() => bukaAksi('selesai', o)} className="text-daun">Selesaikan</button>
            <button type="button" onClick={() => bukaAksi('dp', o)} className="text-biru">Tambah DP</button>
            <button type="button" onClick={() => bukaAksi('batal', o)} aria-label={`Batalkan ${o.number}`} className="text-merah">Batalkan</button>
          </div>
        ) : (
          <p className="mt-1 text-[13px] font-bold">
            {o.status === 'selesai' ? 'Selesai' : 'Dibatalkan'}{o.closed_note ? ` · ${o.closed_note}` : ''}
            {o.sale_id && <> · <Link href={`/struk/${o.sale_id}`} className="text-biru">Lihat nota</Link></>}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="px-5 pb-8">
      <button type="button" onClick={() => { setBaru(true); setError(null); }} className="h-14 w-full rounded-2xl bg-biru text-[16px] font-extrabold text-white">Pesanan baru</button>
      <h2 className="mt-6 text-[17px] font-extrabold">Menunggu diambil ({buka.length})</h2>
      {buka.length === 0 ? (
        <p className="mt-2 rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada pesanan terbuka.</p>
      ) : (
        <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">{buka.map(kartu)}</div>
      )}
      {tutup.length > 0 && (
        <>
          <h2 className="mt-6 text-[17px] font-extrabold">Sudah ditutup</h2>
          <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">{tutup.slice(0, 30).map(kartu)}</div>
        </>
      )}

      <Sheet open={baru} title="Pesanan baru" onClose={() => setBaru(false)}>
        <label htmlFor="ps-pel" className={`${labelCls} mt-2`}>Pelanggan tersimpan (opsional)</label>
        <select id="ps-pel" value={pel} onChange={(e) => setPel(e.target.value)} className={`${inputCls} mt-1.5`}>
          <option value="">— pilih —</option>
          {pelanggan.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label htmlFor="ps-nama" className={`${labelCls} mt-4`}>Atau nama pelanggan</label>
        <input id="ps-nama" value={nama} maxLength={80} onChange={(e) => setNama(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Resto Laut" />
        <p className={`${labelCls} mt-4`}>Barang</p>
        {baris.map((b, i) => (
          <div key={i} className="mt-2 flex gap-2">
            <select aria-label={`Barang ${i + 1}`} value={b.pid} onChange={(e) => setBaris(baris.map((x, j) => j === i ? { ...x, pid: e.target.value } : x))} className={`${inputCls} min-w-0 flex-1`}>
              <option value="">— pilih barang —</option>
              {produk.map((p) => <option key={p.id} value={p.id}>{p.name} · {rp(p.price)}</option>)}
            </select>
            <input aria-label={`Jumlah barang ${i + 1}`} inputMode="decimal" value={b.qty} onChange={(e) => setBaris(baris.map((x, j) => j === i ? { ...x, qty: e.target.value } : x))} className={`${inputCls} num w-20`} />
          </div>
        ))}
        <button type="button" onClick={() => setBaris([...baris, { pid: '', qty: '1' }])} disabled={baris.length >= 50} className="mt-2 text-[14px] font-bold text-biru">Tambah barang</button>
        <p className="mt-3 text-[14px] text-redam">Perkiraan total: <b className="num text-tinta">{rp(perkiraan)}</b> (harga final dihitung saat selesai)</p>
        <label htmlFor="ps-due" className={`${labelCls} mt-4`}>Tanggal ambil (opsional)</label>
        <input id="ps-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} mt-1.5`} />
        <label htmlFor="ps-dp" className={`${labelCls} mt-4`}>Uang muka (DP)</label>
        <input id="ps-dp" type="number" inputMode="numeric" min={0} value={dp} onChange={(e) => setDp(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
        <div className="mt-2"><Seg items={AKUN} value={akun} onChange={setAkun} /></div>
        <label htmlFor="ps-cat" className={`${labelCls} mt-4`}>Catatan (opsional)</label>
        <input id="ps-cat" value={catatan} maxLength={300} onChange={(e) => setCatatan(e.target.value)} className={`${inputCls} mt-1.5`} />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={simpanBaru} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Simpan pesanan'}</button>
      </Sheet>

      <Sheet open={aksi !== null} title={aksi ? (aksi.jenis === 'dp' ? `Tambah DP ${aksi.o.number}` : aksi.jenis === 'batal' ? `Batalkan ${aksi.o.number}` : `Selesaikan ${aksi.o.number}`) : ''} onClose={() => { setAksi(null); setHasil(null); }}>
        {aksi && aksi.jenis === 'dp' && (
          <>
            <label htmlFor="ak-dp" className={`${labelCls} mt-2`}>Jumlah DP tambahan</label>
            <input id="ak-dp" type="number" inputMode="numeric" min={0} value={nilai} onChange={(e) => setNilai(e.target.value)} className={`${inputCls} num mt-1.5`} />
            {aksi.o.dp_amount > 0 ? <p className="mt-2 text-[13px] text-redam">DP susulan lewat akun yang sama: {namaAkun(aksi.o.dp_account)}.</p> : <div className="mt-2"><Seg items={AKUN} value={akunAksi} onChange={setAkunAksi} /></div>}
          </>
        )}
        {aksi && aksi.jenis === 'batal' && (
          <>
            {aksi.o.dp_amount > 0 ? (
              <>
                <p className="mt-2 text-[14px]">Ada DP <b>{rp(aksi.o.dp_amount)}</b>. Apa yang terjadi dengan uang itu?</p>
                <div className="mt-2"><Seg items={boleh_hangus ? [['ya', 'Dikembalikan'], ['tidak', 'Hangus']] : [['ya', 'Dikembalikan']]} value={refund} onChange={setRefund} /></div>
                {refund === 'tidak' && <p className="mt-2 text-[13px] text-redam">DP hangus tetap di kas dan dicatat sebagai pendapatan lain.</p>}
              </>
            ) : <p className="mt-2 text-[14px]">Pesanan ini belum ada DP.</p>}
            <label htmlFor="ak-alasan" className={`${labelCls} mt-4`}>Alasan (opsional)</label>
            <input id="ak-alasan" value={alasan} maxLength={200} onChange={(e) => setAlasan(e.target.value)} className={`${inputCls} mt-1.5`} />
          </>
        )}
        {aksi && aksi.jenis === 'selesai' && !hasil && (
          <>
            <p className="mt-2 text-[14px] text-redam">DP {rp(aksi.o.dp_amount)} dihitung sebagai pembayaran. Pilih cara bayar untuk sisanya.</p>
            <div className="mt-2"><Seg items={[['tunai', 'Tunai'], ['transfer', 'Transfer'], ['qris', 'QRIS']]} value={metode} onChange={setMetode} /></div>
            {metode === 'tunai' && (
              <>
                <label htmlFor="ak-terima" className={`${labelCls} mt-4`}>Uang diterima untuk sisa (kosongkan jika pas)</label>
                <input id="ak-terima" type="number" inputMode="numeric" min={0} value={nilai} onChange={(e) => setNilai(e.target.value)} className={`${inputCls} num mt-1.5`} />
              </>
            )}
          </>
        )}
        {hasil && (
          <div className="mt-2 rounded-xl bg-white p-4 text-[15px]" role="status">
            <p className="font-extrabold">Nota dibuat.</p>
            {hasil.kembali > 0 && <p className="mt-1">Kembalikan ke pelanggan: <b>{rp(hasil.kembali)}</b> (DP lebih besar dari total).</p>}
            <Link href={`/struk/${hasil.sale_id}`} className="mt-2 inline-block font-bold text-biru">Lihat nota</Link>
          </div>
        )}
        {error && <p role="alert" className={pesanError}>{error}</p>}
        {!hasil && aksi && <button type="button" disabled={busy} onClick={jalankan} className={`${aksi.jenis === 'batal' ? btnDark : btnGreen} mt-5`}>{busy ? 'Memproses…' : aksi.jenis === 'dp' ? 'Simpan DP' : aksi.jenis === 'batal' ? 'Batalkan pesanan' : 'Selesaikan dan buat nota'}</button>}
      </Sheet>
    </div>
  );
}
