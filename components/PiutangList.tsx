'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { initials, rp, selisihHari, tglPendek, waLink } from '@/lib/format';
import { btnGreen, inputBigCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

export interface PiutangRow {
  id: string;
  number: string;
  total: number;
  paid: number;
  due_date: string | null;
  name: string;
  phone: string | null;
}

type Cara = 'tunai' | 'transfer' | 'qris';

export default function PiutangList({ rows, timezone, businessName }: { rows: PiutangRow[]; timezone: string; businessName: string }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [sel, setSel] = useState<PiutangRow | null>(null);
  const [amount, setAmount] = useState('');
  const [cara, setCara] = useState<Cara>('tunai');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sisaOf = (r: PiutangRow) => Number(r.total) - Number(r.paid);
  const totalSisa = rows.reduce((a, r) => a + sisaOf(r), 0);

  function open(r: PiutangRow) {
    setSel(r);
    setAmount(String(sisaOf(r)));
    setCara('tunai');
    setError(null);
  }

  async function bayar() {
    if (!sel) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('pay_receivable', { p_sale: sel.id, p_amount: Number(amount), p_method: cara });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast(`Pembayaran ${rp(amount)} dari ${sel.name} dicatat`);
    setSel(null);
    router.refresh();
  }

  if (rows.length === 0) {
    return <p className="rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Tidak ada piutang. Penjualan dengan cara bayar Tempo akan muncul di sini.</p>;
  }

  return (
    <>
      <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
        {rows.map((r) => {
          const d = r.due_date ? selisihHari(r.due_date, timezone) : null;
          const late = d !== null && d < 0;
          const due = r.due_date ? (late ? `Lewat ${-d!} hari` : d === 0 ? 'Jatuh tempo hari ini' : `Jatuh tempo ${tglPendek(r.due_date)}`) : 'Tanpa jatuh tempo';
          const pesan = `Halo ${r.name}, kami dari ${businessName}. Mengingatkan tagihan nota ${r.number} sebesar ${rp(sisaOf(r))}${r.due_date ? `, jatuh tempo ${tglPendek(r.due_date)}` : ''}. Terima kasih.`;
          return (
            <div key={r.id} className="flex items-center gap-3 px-4 py-3.5">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-[15px] font-extrabold ${late ? 'bg-kuning-muda text-[#8A6400]' : 'bg-biru-muda text-biru'}`}>{initials(r.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{r.name}</span>
                <span className={`block text-[13px] font-semibold ${late ? 'text-merah' : 'text-redam'}`}>{due} · {r.number}</span>
              </span>
              <span className="text-right">
                <span className="num block font-extrabold">{rp(sisaOf(r))}</span>
                <span className="mt-0.5 flex justify-end gap-3 text-[13px] font-bold">
                  {r.phone && <a href={waLink(r.phone, pesan)} target="_blank" rel="noopener noreferrer" className="text-daun">WhatsApp</a>}
                  <button type="button" onClick={() => open(r)} className="text-biru">Catat bayar</button>
                </span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[14px] text-redam">Total piutang <b className="num text-tinta">{rp(totalSisa)}</b></p>

      <Sheet open={!!sel} title={sel ? `Pembayaran ${sel.name}` : ''} onClose={() => setSel(null)}>
        {sel && (
          <>
            <p className="mt-1 text-[14px] text-redam">Nota {sel.number}, sisa tagihan <b className="num text-tinta">{rp(sisaOf(sel))}</b></p>
            <label htmlFor="pb-jumlah" className={`${labelCls} mt-4`}>Jumlah dibayar</label>
            <input id="pb-jumlah" type="number" inputMode="numeric" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputBigCls} mt-1.5`} autoFocus />
            <p className="mt-1.5 text-[13px] text-redam">Boleh dicicil. Kosongkan sisanya untuk dibayar nanti.</p>
            <p className={`${labelCls} mt-4`}>Cara bayar</p>
            <div className="mt-2"><Seg items={[['tunai', 'Tunai'], ['transfer', 'Transfer'], ['qris', 'QRIS']]} value={cara} onChange={setCara} /></div>
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button type="button" disabled={busy || !Number(amount)} onClick={bayar} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Catat pembayaran'}</button>
          </>
        )}
      </Sheet>
    </>
  );
}
