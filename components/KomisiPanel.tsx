'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { rp, tglPendek } from '@/lib/format';
import { inputCls, pesanError } from '@/lib/ui';

export type BarisKomisi = { user_id: string; email: string; role: string; pct: number | string; nota: number; omzet: number | string; komisi: number | string };
const PILIHAN: [string, string][] = [['hari', 'Hari ini'], ['minggu', '7 hari'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu']];
const nama = (e: string) => e.split('@')[0];

export default function KomisiPanel({ businessId, admin, userId, rows, pilih, dari, sampai }: {
  businessId: string; admin: boolean; userId: string; rows: BarisKomisi[]; pilih: string; dari: string; sampai: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const total = rows.reduce((a, r) => a + Number(r.komisi), 0);

  async function simpan(r: BarisKomisi) {
    const v = (edit[r.user_id] ?? String(r.pct)).replace(',', '.');
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 100) return setError('Isi persen antara 0 dan 100.');
    setBusy(r.user_id); setError(null);
    const { error } = await supabase.rpc('set_commission_rate', { p_business: businessId, p_user: r.user_id, p_pct: n });
    setBusy(null);
    if (error) return setError(terjemahError(error, 'Persen belum tersimpan.'));
    toast(`Komisi ${nama(r.email)} diatur ${n}%`);
    setEdit((e) => { const c = { ...e }; delete c[r.user_id]; return c; });
    router.refresh();
  }

  return (
    <div className="px-5 pb-10">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Periode">
        {PILIHAN.map(([k, l]) => (
          <Link key={k} href={`/komisi?r=${k}`} aria-current={pilih === k} className={`flex h-10 items-center rounded-full px-4 text-[14px] font-bold ${pilih === k ? 'bg-tinta text-white' : 'bg-white'}`}>{l}</Link>
        ))}
      </div>
      <p className="mt-2 text-[13px] text-redam">{tglPendek(dari)} sampai {tglPendek(sampai)}</p>
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white" aria-label="Komisi per karyawan">
        {rows.length === 0 && <p className="p-5 text-center text-[15px] text-redam">Belum ada data.</p>}
        {rows.map((r) => (
          <div key={r.user_id} className="px-4 py-3.5" data-komisi={nama(r.email)}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[15px] font-bold">{nama(r.email)}{r.user_id === userId ? ' (Anda)' : ''}</p>
              <p className="num text-[18px] font-extrabold">{rp(Number(r.komisi))}</p>
            </div>
            <p className="text-[14px] text-redam"><span className="num">{r.nota}</span> nota · omzet <span className="num">{rp(Number(r.omzet))}</span> · komisi <span className="num">{Number(r.pct)}</span>%</p>
            {admin && (
              <div className="mt-2 flex items-center gap-2">
                <label htmlFor={`pct-${r.user_id}`} className="text-[13px] font-bold">Persen komisi</label>
                <input id={`pct-${r.user_id}`} type="number" inputMode="decimal" min={0} max={100} step="0.1" value={edit[r.user_id] ?? String(Number(r.pct))}
                  onChange={(e) => setEdit((x) => ({ ...x, [r.user_id]: e.target.value }))} className={`${inputCls} num h-10 w-24 text-[15px]`} />
                <button type="button" disabled={busy === r.user_id || edit[r.user_id] === undefined} onClick={() => simpan(r)} className="h-10 rounded-lg bg-biru px-4 text-[14px] font-bold text-white disabled:opacity-40">Simpan</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {rows.length > 1 && <p className="mt-3 text-right text-[15px] font-extrabold" data-total-komisi>Total komisi <span className="num">{rp(total)}</span></p>}
    </div>
  );
}
