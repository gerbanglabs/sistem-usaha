'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { terjemahError } from '@/lib/errors';
import { angka, rp } from '@/lib/format';
import { btnGreen, btnLight, pesanError } from '@/lib/ui';
import Icon from './Icon';
import type { BarisImpor } from '@/lib/impor';

const POTONGAN = 500;

interface Hasil { dibuat: number; dilewati: number; perbarui?: boolean; daftar: { baris: number; nama: string; alasan: string }[] }

export default function ImporProduk({ businessId, defaultTrack, itemL }: { businessId: string; defaultTrack: boolean; itemL: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const input = useRef<HTMLInputElement>(null);
  const [nama, setNama] = useState('');
  const [baris, setBaris] = useState<BarisImpor[] | null>(null);
  const [tak, setTak] = useState<string[]>([]);
  const [membaca, setMembaca] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [kemajuan, setKemajuan] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [perbarui, setPerbarui] = useState(false);

  const valid = baris?.filter((b) => !b.galat) ?? [];
  const rusak = baris?.filter((b) => b.galat) ?? [];

  async function pilih(f: File | null) {
    setError(null); setBaris(null); setHasil(null);
    if (!f) return;
    setNama(f.name);
    if (f.size > 1024 * 1024) return setError('Berkas lebih dari 1 MB. Pecah menjadi beberapa berkas.');
    setMembaca(true);
    try {
      const fd = new FormData();
      fd.set('berkas', f);
      const r = await fetch('/api/impor', { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(j.error ?? 'Berkas tidak bisa dibaca.');
      else { setBaris(j.baris); setTak(j.kolomTidakDikenal ?? []); }
    } catch {
      setError('Tidak bisa terhubung ke internet. Coba lagi.');
    }
    setMembaca(false);
  }

  async function impor() {
    if (!valid.length || mengirim) return;
    setMengirim(true); setError(null); setKemajuan(0);
    const total: Hasil = { dibuat: 0, dilewati: 0, daftar: [], perbarui };
    for (let i = 0; i < valid.length; i += POTONGAN) {
      const potong = valid.slice(i, i + POTONGAN);
      const { data, error } = perbarui
        ? await supabase.rpc('update_products', {
            p_business: businessId,
            // kolom kosong dikirim null agar nilai lama tidak berubah
            p_rows: potong.map((b) => ({ name: b.name, price: b.price, cost: b.cost > 0 ? b.cost : null, unit: b.unit || null, min_stock: b.min_stock > 0 ? b.min_stock : null, barcode: b.barcode || null, category: b.category || null })),
          })
        : await supabase.rpc('import_products', {
            p_business: businessId,
            p_default_track: defaultTrack,
            p_rows: potong.map((b) => ({ name: b.name, price: b.price, cost: b.cost, unit: b.unit, stock: b.stock, min_stock: b.min_stock, barcode: b.barcode, category: b.category })),
          });
      if (error) {
        setError(`${terjemahError(error)}${total.dibuat ? ` ${angka(total.dibuat)} produk dari bagian sebelumnya sudah masuk.` : ' Belum ada produk yang masuk.'}`);
        setHasil(total.dibuat || total.dilewati ? total : null);
        setMengirim(false);
        if (total.dibuat) router.refresh();
        return;
      }
      const d0 = data as { dibuat?: number; diperbarui?: number; dilewati: number; daftar_dilewati: { baris: number; nama: string; alasan: string }[] };
      const d = { ...d0, dibuat: d0.dibuat ?? d0.diperbarui ?? 0 };
      total.dibuat += d.dibuat; total.dilewati += d.dilewati;
      // nomor baris dari server relatif ke potongan; ubah ke nomor baris berkas
      total.daftar.push(...d.daftar_dilewati.map((x) => ({ ...x, baris: potong[x.baris - 1]?.baris ?? x.baris })));
      setKemajuan(Math.min(valid.length, i + POTONGAN));
    }
    setHasil(total); setBaris(null); setMengirim(false);
    router.refresh();
  }

  if (hasil && !baris) {
    return (
      <div className="px-5 pb-10">
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <div className="rounded-2xl bg-daun-muda p-5">
          <p className="text-[20px] font-extrabold text-daun">{angka(hasil.dibuat)} {itemL} berhasil {hasil.perbarui ? 'diperbarui' : 'diimpor'}</p>
          {hasil.dilewati > 0 && <p className="mt-1 text-[14px] text-redam">{angka(hasil.dilewati)} dilewati{hasil.perbarui ? '.' : ' karena barcode sudah dipakai.'}</p>}
        </div>
        {hasil.daftar.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-[13.5px]">
            {hasil.daftar.slice(0, 20).map((d) => <li key={d.baris} className="rounded-xl bg-white px-3 py-2"><b>Baris {d.baris}</b> {d.nama}: {d.alasan}</li>)}
          </ul>
        )}
        <Link href="/stok" className={`${btnGreen} mt-5 flex items-center justify-center`}>Lihat daftar {itemL}</Link>
        <button type="button" onClick={() => { setHasil(null); setNama(''); if (input.current) input.current.value = ''; }} className="mt-2 h-12 w-full rounded-xl text-[15px] font-bold text-biru">Impor berkas lain</button>
      </div>
    );
  }

  return (
    <div className="space-y-4 px-5 pb-10">
      <fieldset className="rounded-2xl bg-white p-4">
        <legend className="px-1 text-[14px] font-bold">Apa yang ingin dilakukan?</legend>
        <label className="flex items-start gap-3 py-1.5 text-[14px]"><input type="radio" name="mode" checked={!perbarui} onChange={() => { setPerbarui(false); setBaris(null); setHasil(null); }} className="mt-1" /><span><b>Tambah {itemL} baru</b><span className="block text-redam">Barcode yang sudah ada dilewati.</span></span></label>
        <label className="flex items-start gap-3 py-1.5 text-[14px]"><input type="radio" name="mode" checked={perbarui} onChange={() => { setPerbarui(true); setBaris(null); setHasil(null); }} className="mt-1" /><span><b>Perbarui {itemL} yang sudah ada</b><span className="block text-redam">Dicocokkan lewat barcode, atau nama yang sama persis. Ubah harga, modal, satuan, kategori, stok minimum. Kolom kosong tidak mengubah apa pun. Stok tidak diubah.</span></span></label>
      </fieldset>
      <ol className="space-y-1.5 rounded-2xl bg-white p-4 text-[14px] leading-relaxed">
        <li><b>1.</b> Unduh berkas contoh, isi dengan {itemL} Anda.</li>
        <li><b>2.</b> Pilih berkas Excel (.xlsx) atau CSV di bawah.</li>
        <li><b>3.</b> Periksa pratinjau, lalu impor.</li>
      </ol>

      <a href="/api/impor/contoh" download className={btnLight}><Icon name="download" />Unduh berkas contoh (Excel)</a>

      <div>
        <label htmlFor="berkas" className="block text-[14px] font-bold">Berkas Excel atau CSV</label>
        <input id="berkas" ref={input} type="file" accept=".xlsx,.csv,.txt" disabled={membaca || mengirim} onChange={(e) => pilih(e.target.files?.[0] ?? null)}
          className="mt-1.5 block w-full rounded-xl border border-garis bg-white p-3 text-[14px] file:mr-3 file:rounded-lg file:border-0 file:bg-biru file:px-3 file:py-2 file:text-[14px] file:font-bold file:text-white" />
        {membaca && <p className="mt-2 text-[14px] text-redam" role="status">Membaca {nama}…</p>}
      </div>

      {error && <p role="alert" className={pesanError}>{error}</p>}

      {baris && (
        <section aria-label="Pratinjau impor">
          <div className="flex gap-2 text-[14px] font-bold">
            <span className="rounded-full bg-daun-muda px-3 py-1.5 text-daun">{angka(valid.length)} siap diimpor</span>
            {rusak.length > 0 && <span className="rounded-full bg-merah-muda px-3 py-1.5 text-merah">{angka(rusak.length)} perlu diperbaiki</span>}
          </div>
          {tak.length > 0 && <p className="mt-2 text-[13px] text-redam">Kolom ini tidak dikenal dan diabaikan: {tak.slice(0, 6).join(', ')}.</p>}

          {rusak.length > 0 && (
            <div className="mt-3">
              <p className="text-[14px] font-bold">Baris bermasalah (tidak ikut diimpor)</p>
              <ul className="mt-1.5 space-y-1.5 text-[13.5px]">
                {rusak.slice(0, 15).map((b) => <li key={b.baris} className="rounded-xl bg-white px-3 py-2"><b>Baris {b.baris}</b> {b.name ? `· ${b.name}` : ''}<br /><span className="text-merah">{b.galat}</span></li>)}
                {rusak.length > 15 && <li className="text-redam">…dan {angka(rusak.length - 15)} baris lain</li>}
              </ul>
              <p className="mt-2 text-[13px] text-redam">Perbaiki di berkas lalu pilih ulang, atau impor yang siap saja dulu.</p>
            </div>
          )}

          {valid.length > 0 && (
            <div className="mt-3">
              <p className="text-[14px] font-bold">{perbarui ? 'Contoh yang akan diperbarui' : 'Contoh yang akan masuk'}</p>
              <ul className="mt-1.5 space-y-1.5">
                {valid.slice(0, 6).map((b) => (
                  <li key={b.baris} className="flex items-baseline justify-between gap-3 rounded-xl bg-white px-3 py-2 text-[14px]">
                    <span className="font-semibold">{b.name}<span className="block text-[12.5px] font-normal text-redam">{[b.category, b.stock !== null ? `stok ${angka(b.stock)}` : null, b.barcode].filter(Boolean).join(' · ')}</span></span>
                    <span className="num font-bold">{rp(b.price ?? 0)}</span>
                  </li>
                ))}
                {valid.length > 6 && <li className="px-1 text-[13px] text-redam">…dan {angka(valid.length - 6)} lainnya</li>}
              </ul>
            </div>
          )}

          <button type="button" disabled={!valid.length || mengirim} onClick={impor} className={`${btnGreen} mt-5`}>
            {mengirim ? `Mengimpor ${angka(kemajuan)} dari ${angka(valid.length)}…` : `${perbarui ? 'Perbarui' : 'Impor'} ${angka(valid.length)} ${itemL}`}
          </button>
        </section>
      )}
    </div>
  );
}
