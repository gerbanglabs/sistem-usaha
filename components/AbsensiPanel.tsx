'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { tglPendek } from '@/lib/format';
import { dariIso, durasi, hariIniDi, keIso } from '@/lib/waktu';
import { btnGreen, btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';

export type RekapAbsen = { user_id: string; email: string; role: string; hari: number; shift: number; jam: number | string; perlu_dicek: number; sedang_masuk: boolean };
export type ShiftAbsen = { id: string; user_id: string; email: string; clock_in: string; clock_out: string | null; lupa: boolean; note: string | null; diedit: boolean };

const PILIHAN: [string, string][] = [['hari', 'Hari ini'], ['minggu', '7 hari'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu']];
const nama = (e: string) => e.split('@')[0];

export default function AbsensiPanel({ businessId, timezone, userId, admin, saya, rekap, shifts, pilih, dari, sampai }: {
  businessId: string; timezone: string; userId: string; admin: boolean; saya: ShiftAbsen | null; rekap: RekapAbsen[]; shifts: ShiftAbsen[]; pilih: string; dari: string; sampai: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | null; user: string } | null>(null);
  const [tgl, setTgl] = useState('');
  const [jamMasuk, setJamMasuk] = useState('08:00');
  const [jamPulang, setJamPulang] = useState('16:00');
  const [catat, setCatat] = useState('');
  const [hapus, setHapus] = useState<ShiftAbsen | null>(null);

  async function tekan(masuk: boolean) {
    setBusy(true); setError(null);
    const { error } = await supabase.rpc(masuk ? 'clock_in' : 'clock_out', { p_business: businessId });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Belum tercatat. Coba lagi.'));
    toast(masuk ? 'Masuk tercatat' : 'Pulang tercatat');
    router.refresh();
  }

  function buka(s: ShiftAbsen | null, user: string) {
    setError(null); setCatat(s?.note ?? '');
    if (s) {
      const a = dariIso(s.clock_in, timezone);
      setTgl(a.tgl); setJamMasuk(a.jam);
      setJamPulang(s.clock_out && !s.lupa ? dariIso(s.clock_out, timezone).jam : '16:00');
    } else { setTgl(hariIniDi(timezone)); setJamMasuk('08:00'); setJamPulang('16:00'); }
    setForm({ id: s?.id ?? null, user });
  }

  async function simpan() {
    if (!form) return;
    if (!tgl) return setError('Isi tanggal.');
    // jam pulang lebih kecil dari jam masuk = shift melewati tengah malam
    const tglPulang = jamPulang <= jamMasuk ? new Date(Date.UTC(+tgl.slice(0, 4), +tgl.slice(5, 7) - 1, +tgl.slice(8, 10) + 1)).toISOString().slice(0, 10) : tgl;
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('save_attendance', {
      p_business: businessId, p_user: form.user, p_in: keIso(tgl, jamMasuk, timezone), p_out: keIso(tglPulang, jamPulang, timezone), p_note: catat.trim() || null, p_id: form.id,
    });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Absensi belum tersimpan.'));
    toast('Absensi disimpan'); setForm(null); router.refresh();
  }

  async function hapusYa() {
    if (!hapus) return;
    setBusy(true);
    const { error } = await supabase.rpc('delete_attendance', { p_id: hapus.id });
    setBusy(false);
    if (error) { setError(terjemahError(error, 'Belum terhapus.')); return; }
    toast('Absensi dihapus'); setHapus(null); router.refresh();
  }

  const wkt = (iso: string) => { const x = dariIso(iso, timezone); return `${tglPendek(x.tgl)} ${x.jam}`; };
  const jamShift = (s: ShiftAbsen) => (s.clock_out && !s.lupa ? durasi((new Date(s.clock_out).getTime() - new Date(s.clock_in).getTime()) / 3600000) : '-');

  return (
    <div className="px-5 pb-10">
      <div className="rounded-2xl bg-white p-4" data-absen-saya>
        {saya ? (
          <>
            <p className="text-[15px]">Anda tercatat <b>masuk</b> sejak <b className="num">{wkt(saya.clock_in)}</b>.</p>
            <button type="button" disabled={busy} onClick={() => tekan(false)} className={`${btnPrimary} mt-3`}>{busy ? 'Mencatat…' : 'Pulang'}</button>
          </>
        ) : (
          <>
            <p className="text-[15px]">Anda belum tercatat masuk.</p>
            <button type="button" disabled={busy} onClick={() => tekan(true)} className={`${btnGreen} mt-3`}>{busy ? 'Mencatat…' : 'Masuk'}</button>
          </>
        )}
        {error && !form && !hapus && <p role="alert" className={pesanError}>{error}</p>}
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Periode">
        {PILIHAN.map(([k, l]) => (
          <Link key={k} href={`/absensi?r=${k}`} aria-current={pilih === k} className={`flex h-10 items-center rounded-full px-4 text-[14px] font-bold ${pilih === k ? 'bg-tinta text-white' : 'bg-white'}`}>{l}</Link>
        ))}
      </div>
      <p className="mt-2 text-[13px] text-redam">{tglPendek(dari)} sampai {tglPendek(sampai)}</p>

      <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white" aria-label="Rekap absensi">
        {rekap.length === 0 && <p className="p-5 text-center text-[15px] text-redam">Belum ada data.</p>}
        {rekap.map((r) => (
          <div key={r.user_id} className="px-4 py-3.5" data-rekap={nama(r.email)}>
            <p className="text-[15px] font-bold">{nama(r.email)}{r.user_id === userId ? ' (Anda)' : ''}{r.sedang_masuk && <span className="ml-2 rounded-full bg-[#E3F4EA] px-2 py-0.5 text-[12px] font-bold text-[#1B6B3A]">Sedang masuk</span>}</p>
            <p className="text-[14px] text-redam"><span className="num">{r.hari}</span> hari · <span className="num">{r.shift}</span> shift · <b className="num text-tinta">{durasi(Number(r.jam))}</b></p>
            {r.perlu_dicek > 0 && <p className="text-[13px] font-semibold text-[#A42A1E]">{r.perlu_dicek} shift lupa Pulang, jam belum dihitung{admin ? '. Perbaiki di daftar bawah.' : '. Minta admin memperbaikinya.'}</p>}
            {admin && <button type="button" onClick={() => buka(null, r.user_id)} className="mt-1 text-[13px] font-bold text-biru">Tambah shift manual</button>}
          </div>
        ))}
      </div>

      <h2 className="mt-6 text-[18px] font-extrabold">Daftar shift</h2>
      <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
        {shifts.length === 0 && <p className="p-5 text-center text-[15px] text-redam">Belum ada shift pada periode ini.</p>}
        {shifts.map((s) => (
          <div key={s.id} className="px-4 py-3" data-shift={nama(s.email)}>
            <p className="text-[15px] font-bold">{nama(s.email)}{s.lupa && <span className="ml-2 rounded-full bg-merah-muda px-2 py-0.5 text-[12px] font-bold text-[#A42A1E]">Lupa pulang</span>}{s.diedit && <span className="ml-2 text-[12px] font-semibold text-redam">diperbaiki admin</span>}</p>
            <p className="num text-[14px] text-redam">{wkt(s.clock_in)} → {s.clock_out && !s.lupa ? dariIso(s.clock_out, timezone).jam : s.clock_out ? '?' : 'sedang masuk'} · {jamShift(s)}</p>
            {s.note && <p className="text-[13px] italic text-redam">“{s.note}”</p>}
            {admin && s.clock_out !== null && (
              <div className="mt-1 flex gap-4 text-[13px] font-bold">
                <button type="button" onClick={() => buka(s, s.user_id)} className="text-biru">{s.lupa ? 'Perbaiki' : 'Ubah'}</button>
                <button type="button" onClick={() => { setHapus(s); setError(null); }} className="text-merah">Hapus</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Sheet open={form !== null} title={form?.id ? 'Ubah shift' : 'Tambah shift'} onClose={() => setForm(null)}>
        <div className="space-y-3 px-5 pb-6">
          <div>
            <label htmlFor="ab-tgl" className={labelCls}>Tanggal masuk</label>
            <input id="ab-tgl" type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="ab-in" className={labelCls}>Jam masuk</label><input id="ab-in" type="time" value={jamMasuk} onChange={(e) => setJamMasuk(e.target.value)} className={`${inputCls} mt-1`} /></div>
            <div><label htmlFor="ab-out" className={labelCls}>Jam pulang</label><input id="ab-out" type="time" value={jamPulang} onChange={(e) => setJamPulang(e.target.value)} className={`${inputCls} mt-1`} /></div>
          </div>
          {jamPulang <= jamMasuk && <p className="text-[13px] text-redam">Jam pulang lebih awal dari jam masuk: dihitung pulang di hari berikutnya.</p>}
          <div><label htmlFor="ab-note" className={labelCls}>Catatan (kalau perlu)</label><input id="ab-note" value={catat} maxLength={100} onChange={(e) => setCatat(e.target.value)} className={`${inputCls} mt-1`} placeholder="Mis. lupa tekan Pulang" /></div>
          {error && <p role="alert" className={pesanError}>{error}</p>}
          <button type="button" disabled={busy} onClick={simpan} className={btnPrimary}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </Sheet>
      <Sheet open={hapus !== null} title="Hapus shift ini?" onClose={() => setHapus(null)}>
        <div className="space-y-3 px-5 pb-6">
          <p className="text-[15px]">{hapus ? `${nama(hapus.email)}, ${wkt(hapus.clock_in)}` : ''}. Tindakan ini tercatat di jejak aktivitas dan tidak bisa dibatalkan.</p>
          {error && <p role="alert" className={pesanError}>{error}</p>}
          <button type="button" disabled={busy} onClick={hapusYa} className="h-14 w-full rounded-2xl bg-merah text-[16px] font-extrabold text-white">Ya, hapus</button>
        </div>
      </Sheet>
    </div>
  );
}
