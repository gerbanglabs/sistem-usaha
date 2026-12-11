'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, rp, selisihHari, tglPendek } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import { btnGreen, btnDark, inputCls, labelCls, pesanError } from '@/lib/ui';

type Frek = 'mingguan' | 'dua_mingguan' | 'bulanan';
export type SoRow = {
  id: string; customer_id: string; label: string; items: { product_id: string; name: string; unit: string | null; qty: number }[];
  frequency: Frek; next_on: string; term_days: number; note: string | null; active: boolean; last_run_on: string | null; last_sale_id: string | null;
};
const FREK: [Frek, string][] = [['mingguan', 'Tiap minggu'], ['dua_mingguan', '2 minggu'], ['bulanan', 'Tiap bulan']];
const namaFrek = (f: Frek) => FREK.find((x) => x[0] === f)?.[1] ?? f;

export default function PesananTetap({ businessId, timeZone, rows, pelanggan, produk }: {
  businessId: string; timeZone: string; rows: SoRow[]; pelanggan: { id: string; name: string }[]; produk: { id: string; name: string; price: number }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [form, setForm] = useState<{ id: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [cust, setCust] = useState('');
  const [frek, setFrek] = useState<Frek>('mingguan');
  const [next, setNext] = useState('');
  const [tempo, setTempo] = useState('14');
  const [note, setNote] = useState('');
  const [baris, setBaris] = useState<{ pid: string; qty: string }[]>([{ pid: '', qty: '1' }]);
  const [hapus, setHapus] = useState<SoRow | null>(null);
  const [hasil, setHasil] = useState<{ id: string; label: string } | null>(null);
  const num = (v: string) => Number(v.replace(',', '.')) || 0;
  const namaPel = (id: string) => pelanggan.find((p) => p.id === id)?.name ?? 'Pelanggan';
  const perkiraan = baris.reduce((s, b) => s + (produk.find((p) => p.id === b.pid)?.price ?? 0) * num(b.qty), 0);

  function buka(o: SoRow | null) {
    setForm({ id: o?.id ?? null }); setError(null);
    setLabel(o?.label ?? ''); setCust(o?.customer_id ?? ''); setFrek(o?.frequency ?? 'mingguan');
    setNext(o?.next_on ?? new Date().toLocaleDateString('en-CA', { timeZone })); setTempo(String(o?.term_days ?? 14)); setNote(o?.note ?? '');
    setBaris(o ? o.items.map((i) => ({ pid: i.product_id, qty: String(i.qty) })) : [{ pid: '', qty: '1' }]);
  }

  async function simpan() {
    const items = baris.filter((b) => b.pid).map((b) => ({ product_id: b.pid, qty: num(b.qty) }));
    if (!label.trim()) return setError('Beri nama pesanan, misalnya "Setoran mingguan".');
    if (!cust) return setError('Pilih pelanggan. Tambahkan dulu di menu Pelanggan bila belum ada.');
    if (items.length === 0) return setError('Pilih minimal satu barang.');
    if (items.some((i) => !(i.qty > 0))) return setError('Jumlah barang harus lebih dari nol.');
    if (new Set(items.map((i) => i.product_id)).size !== items.length) return setError('Ada barang yang dipilih dua kali.');
    if (!next) return setError('Isi tanggal pesanan berikutnya.');
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('save_standing_order', {
      p_business: businessId, p_customer: cust, p_label: label.trim(), p_items: items, p_frequency: frek, p_next_on: next,
      p_term_days: Math.round(num(tempo)), p_note: note.trim() || null, p_id: form?.id ?? null,
    });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Pesanan langganan belum tersimpan.'));
    toast('Pesanan langganan disimpan'); setForm(null); router.refresh();
  }

  async function jalankan(o: SoRow) {
    setBusy(true); setError(null);
    const { data, error } = await supabase.rpc('run_standing_order', { p_id: o.id, p_sale_id: uuid() });
    setBusy(false);
    if (error) { toast(terjemahError(error, 'Nota belum bisa dibuat.')); return; }
    setHasil({ id: String(data), label: o.label }); router.refresh();
  }

  async function jeda(o: SoRow) {
    const { error } = await supabase.rpc('set_standing_active', { p_id: o.id, p_active: !o.active });
    if (error) return toast(terjemahError(error, 'Belum berhasil.'));
    toast(o.active ? 'Dijeda' : 'Diaktifkan lagi'); router.refresh();
  }

  async function hapusYa() {
    if (!hapus) return;
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('delete_standing_order', { p_id: hapus.id });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Belum terhapus.'));
    toast('Pesanan langganan dihapus'); setHapus(null); router.refresh();
  }

  return (
    <div className="px-5 pb-8">
      <button type="button" onClick={() => buka(null)} className="h-14 w-full rounded-2xl bg-biru text-[16px] font-extrabold text-white">Pesanan langganan baru</button>
      {hasil && (
        <p role="status" className="mt-3 rounded-xl bg-white p-4 text-[14px]">Nota tempo untuk <b>{hasil.label}</b> sudah dibuat. <Link href={`/faktur/${hasil.id}`} className="font-bold text-biru">Buka faktur</Link></p>
      )}
      <div className="mt-4 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
        {rows.length === 0 && <p className="p-6 text-center text-[15px] text-redam">Belum ada pesanan langganan.</p>}
        {rows.map((o) => {
          const sel = selisihHari(o.next_on, timeZone);
          const tiba = o.active && sel <= 0;
          return (
            <div key={o.id} className="px-4 py-3.5" data-langganan={o.label}>
              <p className="text-[15px] font-bold">{o.label} · {namaPel(o.customer_id)}{!o.active && <span className="ml-2 text-[12px] font-bold text-redam">DIJEDA</span>}</p>
              <p className="text-[13px] text-redam">{o.items.map((i) => `${angka(i.qty)} ${i.name}`).join(', ')}</p>
              <p className="text-[13px] text-redam">{namaFrek(o.frequency)} · tempo {o.term_days} hari · berikutnya {tglPendek(o.next_on)}{tiba ? (sel === 0 ? ' (hari ini)' : ` (lewat ${-sel} hari)`) : ''}{o.last_run_on ? ` · terakhir ${tglPendek(o.last_run_on)}` : ''}</p>
              <div className="mt-2 flex flex-wrap gap-4 text-[13px] font-bold">
                {o.active && <button type="button" disabled={busy} onClick={() => jalankan(o)} className={tiba ? 'text-daun' : 'text-biru'}>Buat nota sekarang</button>}
                <button type="button" onClick={() => buka(o)} className="text-biru">Ubah</button>
                <button type="button" onClick={() => jeda(o)} className="text-redam">{o.active ? 'Jeda' : 'Aktifkan'}</button>
                <button type="button" onClick={() => { setHapus(o); setError(null); }} aria-label={`Hapus ${o.label}`} className="text-merah">Hapus</button>
              </div>
            </div>
          );
        })}
      </div>

      <Sheet open={form !== null} title={form?.id ? 'Ubah pesanan langganan' : 'Pesanan langganan baru'} onClose={() => setForm(null)}>
        <label htmlFor="sg-label" className={`${labelCls} mt-2`}>Nama pesanan</label>
        <input id="sg-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Setoran mingguan" />
        <label htmlFor="sg-pel" className={`${labelCls} mt-4`}>Pelanggan</label>
        <select id="sg-pel" value={cust} onChange={(e) => setCust(e.target.value)} className={`${inputCls} mt-1.5`}>
          <option value="">— pilih pelanggan —</option>
          {pelanggan.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <p className={`${labelCls} mt-4`}>Barang tiap pesanan</p>
        {baris.map((b, i) => (
          <div key={i} className="mt-2 flex gap-2">
            <select aria-label={`Barang ${i + 1}`} value={b.pid} onChange={(e) => setBaris(baris.map((x, j) => (j === i ? { ...x, pid: e.target.value } : x)))} className={`${inputCls} min-w-0 flex-1`}>
              <option value="">— pilih barang —</option>
              {produk.map((p) => <option key={p.id} value={p.id}>{p.name} · {rp(p.price)}</option>)}
            </select>
            <input aria-label={`Jumlah barang ${i + 1}`} inputMode="decimal" value={b.qty} onChange={(e) => setBaris(baris.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} className={`${inputCls} num w-20`} />
          </div>
        ))}
        <button type="button" onClick={() => setBaris([...baris, { pid: '', qty: '1' }])} disabled={baris.length >= 50} className="mt-2 text-[14px] font-bold text-biru">Tambah barang</button>
        <p className="mt-2 text-[13px] text-redam">Perkiraan tiap nota: <b className="num text-tinta">{rp(perkiraan)}</b> (harga final dihitung saat nota dibuat, termasuk harga langganan pelanggan)</p>
        <p className={`${labelCls} mt-4`}>Jadwal</p>
        <div className="mt-1.5"><Seg items={FREK} value={frek} onChange={setFrek} /></div>
        <label htmlFor="sg-next" className={`${labelCls} mt-4`}>Pesanan berikutnya tanggal</label>
        <input id="sg-next" type="date" value={next} onChange={(e) => setNext(e.target.value)} className={`${inputCls} mt-1.5`} />
        <label htmlFor="sg-tempo" className={`${labelCls} mt-4`}>Jatuh tempo tagihan (hari setelah nota)</label>
        <input id="sg-tempo" type="number" inputMode="numeric" min={0} max={90} value={tempo} onChange={(e) => setTempo(e.target.value)} className={`${inputCls} num mt-1.5`} />
        <label htmlFor="sg-note" className={`${labelCls} mt-4`}>Catatan (opsional)</label>
        <input id="sg-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1.5`} />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={simpan} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
      </Sheet>

      <Sheet open={hapus !== null} title="Hapus pesanan langganan" onClose={() => setHapus(null)}>
        <p className="mt-2 text-[14px]">Jadwal <b>{hapus?.label}</b> dihapus. Nota yang sudah dibuat tidak ikut terhapus.</p>
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={hapusYa} className={`${btnDark} mt-5`}>{busy ? 'Menghapus…' : 'Hapus jadwal'}</button>
      </Sheet>
    </div>
  );
}
