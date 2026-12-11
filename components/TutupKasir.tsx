'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { rp } from '@/lib/format';
import { terjemahError } from '@/lib/errors';
import { btnDark, btnPrimary, inputBigCls, inputCls, labelCls, pesanError } from '@/lib/ui';

export interface SesiAktif {
  opening_cash: number;
  cash_in: number;
  cash_out: number;
  expected_cash: number;
}

export default function TutupKasir({ businessId, sesi }: { businessId: string; sesi: SesiAktif | null }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [modal, setModal] = useState('');
  const [hitung, setHitung] = useState('');
  const [alasan, setAlasan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function buka() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('open_session', { p_business: businessId, p_opening: Number(modal) || 0 });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast('Kasir dibuka. Selamat berjualan.');
    router.refresh();
  }

  async function tutup() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('close_session', { p_business: businessId, p_counted: Number(hitung), p_note: alasan || null });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast('Kasir ditutup. Ringkasan hari ini tersimpan.');
    router.push('/');
    router.refresh();
  }

  if (!sesi) {
    return (
      <div className="px-5 pb-8">
        <p className="text-[15px] leading-relaxed text-redam">Isi uang yang ada di laci sekarang. Angka ini jadi patokan saat Anda menutup kasir nanti.</p>
        <label htmlFor="modal" className={`${labelCls} mt-5`}>Modal awal di laci</label>
        <input id="modal" type="number" inputMode="numeric" min={0} value={modal} onChange={(e) => setModal(e.target.value)} className={`${inputBigCls} mt-1.5`} placeholder="0" autoFocus />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={buka} className={`${btnPrimary} mt-5`}>{busy ? 'Membuka…' : 'Buka kasir'}</button>
      </div>
    );
  }

  const has = hitung.trim() !== '';
  const diff = Number(hitung) - Number(sesi.expected_cash);
  const adaSelisih = has && diff !== 0;

  return (
    <div className="px-5 pb-8">
      <p className="text-[14px] text-redam">Hitung uang tunai di laci, lalu cocokkan dengan catatan.</p>
      <div className="nota mt-4 space-y-2.5 px-5 pb-6 pt-5 text-[15px]">
        <div className="leader"><span>Modal awal</span><i /><b className="num">{rp(sesi.opening_cash)}</b></div>
        <div className="leader"><span>Uang tunai masuk</span><i /><b className="num">{rp(sesi.cash_in)}</b></div>
        <div className="leader"><span>Uang tunai keluar</span><i /><b className="num">− {rp(sesi.cash_out)}</b></div>
        <div className="leader border-t-2 border-dashed border-garis pt-3"><span className="font-bold">Seharusnya di laci</span><i /><b className="num text-[18px]">{rp(sesi.expected_cash)}</b></div>
      </div>

      <label htmlFor="hitung" className={`${labelCls} mt-4`}>Uang yang Anda hitung</label>
      <input id="hitung" type="number" inputMode="numeric" min={0} value={hitung} onChange={(e) => setHitung(e.target.value)} className={`${inputBigCls} mt-1.5`} placeholder="0" />

      <div className={`mt-3 flex items-baseline justify-between rounded-2xl p-4 ${!adaSelisih ? 'bg-white' : diff < 0 ? 'bg-merah-muda' : 'bg-kuning-muda'}`}>
        <span className="text-[14px] font-semibold text-redam">Selisih</span>
        <span className={`num text-[24px] font-extrabold ${adaSelisih && diff < 0 ? 'text-merah' : ''}`}>{adaSelisih && diff > 0 ? '+ ' : ''}{rp(has ? diff : 0)}</span>
      </div>

      {adaSelisih && (
        <div className="mt-3">
          <label htmlFor="alasan" className={labelCls}>Alasan selisih</label>
          <input id="alasan" value={alasan} onChange={(e) => setAlasan(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Contoh: kembalian salah hitung" />
        </div>
      )}

      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="button" disabled={busy || !has || (adaSelisih && !alasan.trim())} onClick={tutup} className={`${btnDark} mt-5`}>
        {busy ? 'Menutup…' : 'Tutup kasir'}
      </button>
    </div>
  );
}
