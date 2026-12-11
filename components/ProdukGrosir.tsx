'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, rp } from '@/lib/format';
import { inputCls, labelCls, pesanError } from '@/lib/ui';

export type Tingkat = { id: string; min_qty: number; price: number };
export type Satuan = { id: string; name: string; factor: number; price: number; active: boolean };

export default function ProdukGrosir({ businessId, productId, unit, harga, tingkat, satuan }: {
  businessId: string; productId: string; unit: string; harga: number; tingkat: Tingkat[]; satuan: Satuan[];
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [tMin, setTMin] = useState('');
  const [tHarga, setTHarga] = useState('');
  const [sNama, setSNama] = useState('');
  const [sFaktor, setSFaktor] = useState('');
  const [sHarga, setSHarga] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function jalankan(f: () => PromiseLike<{ error: unknown }>, ok: string, fallback: string) {
    setBusy(true);
    setError(null);
    const { error } = await f();
    setBusy(false);
    if (error) { setError(terjemahError(error as never, fallback)); return false; }
    toast(ok);
    router.refresh();
    return true;
  }
  async function tambahTingkat() {
    const m = Number(tMin), h = Number(tHarga);
    if (!(m > 0)) { setError('Isi jumlah minimal, lebih dari nol.'); return; }
    if (tHarga === '' || !(h >= 0)) { setError('Isi harga per satuan untuk jumlah itu.'); return; }
    if (await jalankan(() => supabase.from('price_tiers').insert({ business_id: businessId, product_id: productId, min_qty: m, price: h }), 'Harga bertingkat ditambahkan', 'Belum tersimpan. Jumlah minimal tidak boleh sama dengan yang sudah ada.')) { setTMin(''); setTHarga(''); }
  }
  async function tambahSatuan() {
    const f = Number(sFaktor), h = Number(sHarga);
    if (!sNama.trim()) { setError('Isi nama satuan, mis. Box atau Dus.'); return; }
    if (!(f > 0)) { setError('Isi isi per satuan, lebih dari nol.'); return; }
    if (sHarga === '' || !(h >= 0)) { setError('Isi harga per satuan itu.'); return; }
    if (await jalankan(() => supabase.from('product_units').insert({ business_id: businessId, product_id: productId, name: sNama.trim(), factor: f, price: h }), 'Satuan ditambahkan', 'Belum tersimpan. Nama satuan tidak boleh sama dengan yang sudah ada.')) { setSNama(''); setSFaktor(''); setSHarga(''); }
  }

  return (
    <section aria-label="Harga grosir" className="px-5 pb-8">
      <h2 className="text-[18px] font-extrabold">Harga bertingkat</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-redam">Harga turun otomatis di kasir kalau jumlah beli mencapai batas. Harga normal: {rp(harga)} per {unit}.</p>
      {tingkat.length > 0 && (
        <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {[...tingkat].sort((a, b) => Number(a.min_qty) - Number(b.min_qty)).map((t) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-3">
              <p className="min-w-0 flex-1 text-[15px] font-bold">Mulai {angka(t.min_qty)} {unit}</p>
              <p className="num text-[14px] font-semibold">{rp(Number(t.price))}</p>
              <button type="button" aria-label={`Hapus tingkat ${angka(t.min_qty)}`} onClick={() => jalankan(() => supabase.from('price_tiers').delete().eq('id', t.id), 'Tingkat dihapus', 'Belum terhapus.')} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold text-merah">Hapus</button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3 rounded-2xl bg-white p-4">
        <div>
          <label htmlFor="tier-min" className={labelCls}>Mulai dari ({unit})</label>
          <input id="tier-min" type="number" inputMode="decimal" min={0} step="any" value={tMin} onChange={(e) => setTMin(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="10" />
        </div>
        <div>
          <label htmlFor="tier-harga" className={labelCls}>Harga per {unit}</label>
          <input id="tier-harga" type="number" inputMode="numeric" min={0} value={tHarga} onChange={(e) => setTHarga(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
        </div>
        <button type="button" disabled={busy} onClick={tambahTingkat} className="col-span-2 h-12 rounded-xl bg-biru text-[15px] font-bold text-white disabled:opacity-50">Tambah tingkat harga</button>
      </div>

      <h2 className="mt-8 text-[18px] font-extrabold">Satuan jual lain</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-redam">Jual per kemasan, mis. Box berisi 10 {unit}. Stok tetap dihitung dalam {unit}, dan harga satuan ini berdiri sendiri. Isi per satuan tidak bisa diubah setelah dibuat.</p>
      {satuan.length > 0 && (
        <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {satuan.map((u) => (
            <div key={u.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] font-bold ${u.active ? '' : 'text-redam line-through'}`}>{u.name}</p>
                <p className="num text-[13px] text-redam">isi {angka(u.factor)} {unit} · {rp(Number(u.price))}</p>
              </div>
              <button type="button" onClick={() => jalankan(() => supabase.from('product_units').update({ active: !u.active }).eq('id', u.id), u.active ? 'Satuan dinonaktifkan' : 'Satuan diaktifkan', 'Belum tersimpan.')} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold">{u.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
              <button type="button" aria-label={`Hapus satuan ${u.name}`} onClick={() => jalankan(() => supabase.from('product_units').delete().eq('id', u.id), 'Satuan dihapus', 'Belum terhapus.')} className="h-10 rounded-lg bg-kertas px-3 text-[13px] font-bold text-merah">Hapus</button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 rounded-2xl bg-white p-4">
        <label htmlFor="sat-nama" className={labelCls}>Nama satuan</label>
        <input id="sat-nama" value={sNama} maxLength={20} onChange={(e) => setSNama(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Box 10 kg" />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="sat-faktor" className={labelCls}>Isi ({unit})</label>
            <input id="sat-faktor" type="number" inputMode="decimal" min={0} step="any" value={sFaktor} onChange={(e) => setSFaktor(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="10" />
          </div>
          <div>
            <label htmlFor="sat-harga" className={labelCls}>Harga satuan</label>
            <input id="sat-harga" type="number" inputMode="numeric" min={0} value={sHarga} onChange={(e) => setSHarga(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
          </div>
        </div>
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={tambahSatuan} className="mt-3 h-12 w-full rounded-xl bg-biru text-[15px] font-bold text-white disabled:opacity-50">Tambah satuan</button>
      </div>
    </section>
  );
}
