'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { rp, tanggalWaktu } from '@/lib/format';
import { inputBigCls, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

type Akun = 'tunai' | 'bank' | 'ewallet';
export type SaldoRiwayat = { id: string; kind: string; amount: number; account: string | null; note: string | null; nota: string | null; email: string | null; created_at: string };

const KIND: Record<string, { label: string; plus: boolean }> = {
  topup: { label: 'Top-up', plus: true },
  batal: { label: 'Kembali (nota batal)', plus: true },
  pakai: { label: 'Dipakai bayar', plus: false },
  tarik: { label: 'Dikembalikan ke pelanggan', plus: false },
};

export default function SaldoPelanggan({
  businessId, customerId, customerName, saldo, riwayat, bisaKelola, timezone,
}: {
  businessId: string; customerId: string; customerName: string; saldo: number; riwayat: SaldoRiwayat[]; bisaKelola: boolean; timezone: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [mode, setMode] = useState<'topup' | 'tarik' | null>(null);
  const [amount, setAmount] = useState('');
  const [akun, setAkun] = useState<Akun>('tunai');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function buka(m: 'topup' | 'tarik') {
    setMode(m); setAmount(''); setAkun('tunai'); setNote(''); setError(null);
  }

  async function simpan() {
    if (!mode) return;
    const n = Number(amount);
    if (!n || n <= 0) return setError('Isi jumlah uang dulu.');
    if (mode === 'topup' && n < 1000) return setError('Top-up minimal Rp 1.000.');
    if (mode === 'tarik' && n > saldo) return setError('Jumlah melebihi saldo pelanggan.');
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc(mode === 'topup' ? 'topup_saldo' : 'tarik_saldo', {
      p_business: businessId, p_customer: customerId, p_amount: n, p_account: akun, p_note: note.trim() || null,
    });
    setBusy(false);
    if (e) return setError(terjemahError(e, 'Belum tersimpan. Periksa internet lalu coba lagi.'));
    toast(mode === 'topup' ? `Saldo ${customerName} bertambah ${rp(n)}` : `Saldo ${customerName} dikembalikan ${rp(n)}`);
    setMode(null);
    router.refresh();
  }

  return (
    <section className="mt-5 rounded-2xl bg-white p-4" aria-label="Saldo pelanggan">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-bold text-redam">Saldo pelanggan</p>
          <p className="num text-[24px] font-extrabold" data-testid="saldo-nilai">{rp(saldo)}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => buka('topup')} className="h-11 rounded-xl bg-biru px-4 text-[14px] font-bold text-white">Top-up</button>
          {bisaKelola && saldo > 0 && <button type="button" onClick={() => buka('tarik')} className="h-11 rounded-xl bg-kertas px-4 text-[14px] font-bold">Kembalikan</button>}
        </div>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-redam">Titipan uang pelanggan (deposit atau gift card). Dipakai di kasir lewat Tempo, centang Pakai saldo. Top-up bukan penjualan; penjualan dicatat saat nota dibuat.</p>

      {riwayat.length > 0 && (
        <div className="mt-3 divide-y divide-garis border-t border-garis">
          {riwayat.map((r) => {
            const k = KIND[r.kind] ?? { label: r.kind, plus: false };
            return (
              <div key={r.id} className="flex items-start justify-between gap-3 py-2.5 text-[14px]">
                <span>
                  <b className="block">{k.label}{r.nota ? ` · ${r.nota}` : ''}</b>
                  <span className="text-[12.5px] text-redam">{tanggalWaktu(r.created_at, timezone)}{r.email ? ` · ${r.email}` : ''}{r.note && r.kind !== 'pakai' && r.kind !== 'batal' ? ` · ${r.note}` : ''}</span>
                </span>
                <b className={`num shrink-0 ${k.plus ? 'text-[#14693F]' : 'text-[#A42A1E]'}`}>{k.plus ? '+' : '-'}{rp(Number(r.amount))}</b>
              </div>
            );
          })}
        </div>
      )}

      <Sheet open={mode !== null} title={mode === 'topup' ? `Top-up saldo ${customerName}` : `Kembalikan saldo ${customerName}`} onClose={() => setMode(null)}>
        <label htmlFor="sd-jumlah" className={`${labelCls} mt-4`}>Jumlah</label>
        <input id="sd-jumlah" type="number" inputMode="numeric" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputBigCls} mt-1.5`} placeholder="0" autoFocus />
        <p className={`${labelCls} mt-4`}>{mode === 'topup' ? 'Uang diterima lewat' : 'Uang dikembalikan lewat'}</p>
        <div className="mt-2"><Seg items={[['tunai', 'Tunai'], ['bank', 'Bank'], ['ewallet', 'E-wallet']]} value={akun} onChange={setAkun} /></div>
        <label htmlFor="sd-note" className={`${labelCls} mt-4`}>Catatan</label>
        <input id="sd-note" value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Misalnya: hadiah ulang tahun" />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={simpan} className="mt-5 h-14 w-full rounded-2xl bg-daun text-[16px] font-extrabold text-white disabled:bg-[#B9C2D4]">{busy ? 'Menyimpan…' : 'Simpan'}</button>
      </Sheet>
    </section>
  );
}
