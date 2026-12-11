'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { terjemahError } from '@/lib/errors';
import Icon from './Icon';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { angka, initials, rp, waLink } from '@/lib/format';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';

interface Props {
  customer: { id: string; name: string; phone: string | null; note: string | null };
  businessName: string;
  stat: { trx: number; spent: number; hariLalu: number | null; hutang: number };
  loyalty: { aktif: boolean; rupiahPerPoin: number; sisa: number; dapat: number };
  bisaUbah: boolean;
}

export default function PelangganDetail({ customer: c, businessName, stat, loyalty, bisaUbah }: Props) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(c.name);
  const [phone, setPhone] = useState(c.phone ?? '');
  const [note, setNote] = useState(c.note ?? '');
  const [tukar, setTukar] = useState(false);
  const [poin, setPoin] = useState('');
  const [catatan, setCatatan] = useState('');
  const [kunci] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function simpan() {
    if (!name.trim()) return setError('Isi nama pelanggan dulu.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('customers').update({ name: name.trim(), phone: phone.trim() || null, note: note.trim() || null }).eq('id', c.id);
    setBusy(false);
    if (error) return setError('Belum tersimpan. Coba lagi.');
    toast('Data pelanggan diperbarui');
    setEdit(false);
    router.refresh();
  }

  async function tukarPoin() {
    const n = Math.floor(Number(poin));
    if (!Number.isFinite(n) || n < 1) return setError('Isi jumlah poin yang ditukar.');
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('redeem_points', { p_customer: c.id, p_points: n, p_note: catatan.trim() || null, p_id: kunci });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast(`${angka(n)} poin ditukar. Sisa ${angka(Number((data as { sisa: number | null })?.sisa ?? loyalty.sisa - n))} poin.`);
    setTukar(false);
    setPoin('');
    setCatatan('');
    router.refresh();
  }

  const pesanKangen = `Halo ${c.name}, terima kasih sudah berbelanja di ${businessName}. Sudah lama tidak mampir, kami tunggu kedatangannya lagi ya.${loyalty.aktif && loyalty.sisa > 0 ? ` Poin Anda saat ini ${angka(loyalty.sisa)}.` : ''}`;
  const pesanPoin = `Halo ${c.name}, poin Anda di ${businessName} saat ini ${angka(loyalty.sisa)}. Boleh ditukarkan saat berbelanja berikutnya.`;
  const pesanTagih = `Halo ${c.name}, pengingat dari ${businessName}: masih ada tagihan ${rp(stat.hutang)}. Mohon info kapan bisa dibayar. Terima kasih.`;

  return (
    <>
      <div className="mt-1 flex items-center gap-3">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-biru-muda text-[18px] font-extrabold text-biru">{initials(c.name)}</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[24px] font-extrabold tracking-tight">{c.name}</h1>
          <p className="truncate text-[14px] text-redam">{c.phone || 'Tanpa nomor WhatsApp'}</p>
        </div>
        <button type="button" onClick={() => { setEdit(true); setError(null); }} className="h-11 rounded-xl bg-white px-4 text-[14px] font-bold">Ubah</button>
      </div>
      {c.note && <p className="mt-3 rounded-xl bg-kuning-muda p-3 text-[14px]">{c.note}</p>}

      <div className="nota mt-4 px-5 pb-5 pt-4 text-[15px]">
        <div className="space-y-2.5">
          <div className="leader"><span>Total belanja</span><i /><b className="num">{rp(stat.spent)}</b></div>
          <div className="leader"><span>Jumlah transaksi</span><i /><b className="num">{angka(stat.trx)}</b></div>
          <div className="leader"><span>Belanja terakhir</span><i /><b className="num">{stat.hariLalu == null ? 'Belum pernah' : stat.hariLalu === 0 ? 'Hari ini' : `${stat.hariLalu} hari lalu`}</b></div>
          {stat.trx > 0 && <div className="leader"><span>Rata-rata per belanja</span><i /><b className="num">{rp(stat.spent / stat.trx)}</b></div>}
          {stat.hutang > 0 && <div className="leader"><span className="font-bold text-merah">Belum dibayar</span><i /><b className="num text-merah">{rp(stat.hutang)}</b></div>}
        </div>
      </div>

      {loyalty.aktif ? (
        <section className="mt-4 rounded-2xl bg-white p-4" aria-label="Poin loyalitas">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-redam">Poin tersedia</p>
              <p className="num text-[30px] font-extrabold leading-none">{angka(loyalty.sisa)}</p>
            </div>
            <button type="button" disabled={loyalty.sisa < 1} onClick={() => { setTukar(true); setError(null); }} className="h-11 rounded-xl bg-biru px-4 text-[14px] font-bold text-white disabled:bg-[#B9C2D4]">Tukar poin</button>
          </div>
          <p className="mt-2 text-[12.5px] text-redam">1 poin tiap belanja {rp(loyalty.rupiahPerPoin)}. Total didapat {angka(loyalty.dapat)} poin.</p>
        </section>
      ) : (
        bisaUbah && <p className="mt-4 rounded-xl bg-white p-3 text-[13px] text-redam">Poin loyalitas belum aktif. Aktifkan di Lainnya → Pengaturan usaha.</p>
      )}

      <div className="mt-4 grid gap-2">
        {c.phone ? (
          <>
            <a href={waLink(c.phone, pesanKangen)} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-bold"><Icon name="chat" />Sapa lewat WhatsApp</a>
            {loyalty.aktif && loyalty.sisa > 0 && <a href={waLink(c.phone, pesanPoin)} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-bold"><Icon name="chat" />Kabari soal poin</a>}
            {stat.hutang > 0 && <a href={waLink(c.phone, pesanTagih)} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-bold"><Icon name="chat" />Ingatkan tagihan</a>}
          </>
        ) : (
          <p className="text-[13px] text-redam">Tambahkan nomor WhatsApp lewat tombol Ubah untuk mengirim pesan.</p>
        )}
      </div>

      <Sheet open={edit} title="Ubah pelanggan" onClose={() => setEdit(false)}>
        <label htmlFor="pd-nama" className={`${labelCls} mt-4`}>Nama</label>
        <input id="pd-nama" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={`${inputCls} mt-1.5`} />
        <label htmlFor="pd-hp" className={`${labelCls} mt-4`}>Nomor WhatsApp</label>
        <input id="pd-hp" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="08123456789" />
        <label htmlFor="pd-cat" className={`${labelCls} mt-4`}>Catatan</label>
        <input id="pd-cat" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={`${inputCls} mt-1.5`} placeholder="Contoh: suka kopi tanpa gula" />
        {error && edit && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={simpan} className={`${btnPrimary} mt-5`}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
      </Sheet>

      <Sheet open={tukar} title="Tukar poin" onClose={() => setTukar(false)}>
        <p className="mt-3 text-[14px] text-redam">Sisa {angka(loyalty.sisa)} poin. Berikan hadiah atau diskonnya di kasir, lalu catat penukarannya di sini.</p>
        <label htmlFor="tp-n" className={`${labelCls} mt-4`}>Poin yang ditukar</label>
        <input id="tp-n" type="number" inputMode="numeric" min={1} max={loyalty.sisa} value={poin} onChange={(e) => setPoin(e.target.value)} className={`${inputCls} num mt-1.5`} />
        <label htmlFor="tp-c" className={`${labelCls} mt-4`}>Untuk apa</label>
        <input id="tp-c" value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={200} className={`${inputCls} mt-1.5`} placeholder="Contoh: diskon Rp10.000" />
        {error && tukar && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={tukarPoin} className={`${btnPrimary} mt-5`}>{busy ? 'Menyimpan…' : 'Catat penukaran'}</button>
      </Sheet>
    </>
  );
}
