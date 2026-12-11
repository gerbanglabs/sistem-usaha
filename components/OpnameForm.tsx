'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka } from '@/lib/format';
import { btnGreen, inputCls, pesanError } from '@/lib/ui';

export type OpnameRow = { id: string; name: string; stock: number; unit: string; bahan?: boolean };

export default function OpnameForm({ businessId, rows }: { businessId: string; rows: OpnameRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [hitung, setHitung] = useState<Record<string, string>>({});
  const [cari, setCari] = useState('');
  const [catatan, setCatatan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const angkaDari = (v: string) => Math.round(Number(v.replace(',', '.')) * 1000) / 1000;
  const berubah = rows.filter((r) => hitung[r.id] !== undefined && hitung[r.id] !== '' && Number.isFinite(angkaDari(hitung[r.id])) && angkaDari(hitung[r.id]) !== Number(r.stock));
  const tampil = rows.filter((r) => r.name.toLowerCase().includes(cari.trim().toLowerCase()));

  async function simpan() {
    setError(null);
    if (berubah.some((r) => angkaDari(hitung[r.id]) < 0)) return setError('Hasil hitung tidak boleh minus.');
    setBusy(true);
    const { data, error } = await supabase.rpc('stock_opname', {
      p_business: businessId,
      p_rows: berubah.map((r) => ({ product_id: r.id, counted: angkaDari(hitung[r.id]) })),
      p_note: catatan.trim() || null,
    });
    setBusy(false);
    if (error) return setError(terjemahError(error));
    toast(`Opname selesai, ${angka((data as { diubah?: number } | null)?.diubah ?? berubah.length)} barang disesuaikan`);
    setHitung({});
    router.push('/stok');
    router.refresh();
  }

  return (
    <div className="px-5 pb-28">
      <input value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Cari barang" placeholder="Cari barang" className="h-12 w-full rounded-xl bg-white px-4 text-[15px] font-medium" />
      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada barang yang stoknya dihitung.</p>
      ) : (
        <div className="mt-3 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {tampil.map((r) => {
            const v = hitung[r.id];
            const sel = v !== undefined && v !== '' ? angkaDari(v) - Number(r.stock) : 0;
            return (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold">{r.name}{r.bahan && <span className="ml-2 rounded-full bg-kuning-muda px-2 py-0.5 text-[12px] font-bold text-[#6B4E00]">Bahan</span>}</p>
                  <p className="num text-[13px] text-redam">Di sistem {angka(r.stock)} {r.unit}{sel !== 0 && <b className={sel < 0 ? ' text-merah' : ' text-daun'}> · selisih {sel > 0 ? '+' : ''}{angka(sel)}</b>}</p>
                </div>
                <input aria-label={`Hasil hitung ${r.name}`} inputMode="decimal" value={v ?? ''} onChange={(e) => setHitung({ ...hitung, [r.id]: e.target.value })} placeholder={angka(r.stock)} className={`${inputCls} num w-24 text-center`} />
              </div>
            );
          })}
        </div>
      )}
      <label htmlFor="op-cat" className="mt-4 block text-[14px] font-bold">Catatan (opsional)</label>
      <input id="op-cat" value={catatan} maxLength={200} onChange={(e) => setCatatan(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Contoh: opname akhir bulan" />
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <div className="fixed bottom-[88px] left-1/2 z-20 w-full max-w-[560px] -translate-x-1/2 px-4">
        <button type="button" disabled={busy || berubah.length === 0} onClick={simpan} className={btnGreen}>
          {busy ? 'Menyimpan…' : berubah.length === 0 ? 'Isi hasil hitung dulu' : `Simpan ${berubah.length} selisih`}
        </button>
      </div>
    </div>
  );
}
