'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, rp, tglPendek } from '@/lib/format';
import { btnGreen, inputCls, labelCls, pesanError } from '@/lib/ui';

export type PromoRow = {
  id: string; name: string; kind: 'persen' | 'nominal'; value: number; code: string | null; min_subtotal: number;
  starts_on: string | null; ends_on: string | null; jam_mulai: string | null; jam_selesai: string | null;
  max_uses: number | null; used_count: number; active: boolean;
};

export default function PromoManager({ businessId, rows }: { businessId: string; rows: PromoRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [buka, setBuka] = useState(false);
  const [f, setF] = useState({ name: '', kind: 'persen' as 'persen' | 'nominal', value: '', code: '', min: '', s: '', e: '', j1: '', j2: '', max: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function simpan() {
    const v = Number(f.value);
    if (!f.name.trim()) return setError('Isi nama promo.');
    if (!(v > 0)) return setError('Isi besar diskon, lebih dari nol.');
    if (f.kind === 'persen' && v > 100) return setError('Diskon persen maksimal 100.');
    if (!!f.j1 !== !!f.j2) return setError('Isi jam mulai dan jam selesai, atau kosongkan keduanya.');
    if (f.s && f.e && f.s > f.e) return setError('Tanggal mulai tidak boleh setelah tanggal selesai.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('promos').insert({
      business_id: businessId, name: f.name.trim(), kind: f.kind, value: v,
      code: f.code.trim() ? f.code.trim().toUpperCase() : null,
      min_subtotal: Number(f.min) || 0, starts_on: f.s || null, ends_on: f.e || null,
      jam_mulai: f.j1 || null, jam_selesai: f.j2 || null, max_uses: f.max ? Number(f.max) : null,
    });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Promo belum tersimpan. Pastikan kode belum dipakai promo lain.'));
    toast('Promo ditambahkan');
    setBuka(false);
    setF({ name: '', kind: 'persen', value: '', code: '', min: '', s: '', e: '', j1: '', j2: '', max: '' });
    router.refresh();
  }
  async function ubah(r: PromoRow, aksi: 'aktif' | 'hapus') {
    const { error } = aksi === 'hapus' ? await supabase.from('promos').delete().eq('id', r.id) : await supabase.from('promos').update({ active: !r.active }).eq('id', r.id);
    if (error) toast(terjemahError(error)); else { toast(aksi === 'hapus' ? 'Promo dihapus' : r.active ? 'Promo dinonaktifkan' : 'Promo diaktifkan'); router.refresh(); }
  }
  const ringkas = (r: PromoRow) => [
    r.code ? `Kode ${r.code}` : 'Otomatis',
    Number(r.min_subtotal) > 0 ? `min. belanja ${rp(r.min_subtotal)}` : null,
    r.jam_mulai && r.jam_selesai ? `jam ${r.jam_mulai.slice(0, 5)}–${r.jam_selesai.slice(0, 5)}` : null,
    r.starts_on || r.ends_on ? `${r.starts_on ? tglPendek(r.starts_on) : '…'} s/d ${r.ends_on ? tglPendek(r.ends_on) : '…'}` : null,
    r.max_uses !== null ? `terpakai ${angka(r.used_count)}/${angka(r.max_uses)}` : r.used_count > 0 ? `terpakai ${angka(r.used_count)}x` : null,
  ].filter(Boolean).join(' · ');

  return (
    <div className="px-5 pb-8">
      <button type="button" onClick={() => { setBuka(true); setError(null); }} className="h-14 w-full rounded-2xl bg-biru text-[16px] font-extrabold text-white">Tambah promo</button>
      {rows.length === 0 ? (
        <p className="mt-5 rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada promo. Contoh: Diskon 10% setiap hari, atau voucher HEMAT5 potongan Rp5.000.</p>
      ) : (
        <div className="mt-5 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {rows.map((r) => (
            <div key={r.id} className="px-4 py-3.5">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className={`text-[15px] font-bold ${r.active ? '' : 'text-redam line-through'}`}>{r.name} · {r.kind === 'persen' ? `${angka(r.value)}%` : rp(r.value)}</p>
                  <p className="text-[13px] text-redam">{ringkas(r)}</p>
                </div>
              </div>
              <div className="mt-2 flex gap-4 text-[13px] font-bold">
                <button type="button" onClick={() => ubah(r, 'aktif')} className="text-biru">{r.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                <button type="button" onClick={() => ubah(r, 'hapus')} aria-label={`Hapus promo ${r.name}`} className="text-merah">Hapus</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet open={buka} title="Tambah promo" onClose={() => setBuka(false)}>
        <label htmlFor="pr-nama" className={`${labelCls} mt-2`}>Nama promo</label>
        <input id="pr-nama" value={f.name} maxLength={40} onChange={set('name')} className={`${inputCls} mt-1.5`} placeholder="Happy hour" />
        <p className={`${labelCls} mt-4`}>Jenis diskon</p>
        <div className="mt-2"><Seg items={[['persen', 'Persen'], ['nominal', 'Rupiah']]} value={f.kind} onChange={(k) => setF({ ...f, kind: k })} /></div>
        <label htmlFor="pr-nilai" className={`${labelCls} mt-4`}>{f.kind === 'persen' ? 'Diskon (%)' : 'Potongan (Rp)'}</label>
        <input id="pr-nilai" type="number" inputMode="decimal" min={0} value={f.value} onChange={set('value')} className={`${inputCls} num mt-1.5`} placeholder={f.kind === 'persen' ? '10' : '5000'} />
        <label htmlFor="pr-kode" className={`${labelCls} mt-4`}>Kode voucher (kosongkan untuk promo otomatis)</label>
        <input id="pr-kode" value={f.code} maxLength={20} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} className={`${inputCls} mt-1.5`} placeholder="HEMAT5" />
        <label htmlFor="pr-min" className={`${labelCls} mt-4`}>Belanja minimal (opsional)</label>
        <input id="pr-min" type="number" inputMode="numeric" min={0} value={f.min} onChange={set('min')} className={`${inputCls} num mt-1.5`} placeholder="Rp 0" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div><label htmlFor="pr-j1" className={labelCls}>Jam mulai</label><input id="pr-j1" type="time" value={f.j1} onChange={set('j1')} className={`${inputCls} mt-1.5`} /></div>
          <div><label htmlFor="pr-j2" className={labelCls}>Jam selesai</label><input id="pr-j2" type="time" value={f.j2} onChange={set('j2')} className={`${inputCls} mt-1.5`} /></div>
          <div><label htmlFor="pr-s" className={labelCls}>Mulai tanggal</label><input id="pr-s" type="date" value={f.s} onChange={set('s')} className={`${inputCls} mt-1.5`} /></div>
          <div><label htmlFor="pr-e" className={labelCls}>Sampai tanggal</label><input id="pr-e" type="date" value={f.e} onChange={set('e')} className={`${inputCls} mt-1.5`} /></div>
        </div>
        <label htmlFor="pr-max" className={`${labelCls} mt-4`}>Batas pemakaian (opsional)</label>
        <input id="pr-max" type="number" inputMode="numeric" min={1} value={f.max} onChange={set('max')} className={`${inputCls} num mt-1.5`} placeholder="Tanpa batas" />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={simpan} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Simpan promo'}</button>
      </Sheet>
    </div>
  );
}
