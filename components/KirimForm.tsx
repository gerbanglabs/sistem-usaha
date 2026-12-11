'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { btnGreen, inputCls, labelCls, pesanError } from '@/lib/ui';

export default function KirimForm({ saleId, address, courier, fee }: { saleId: string; address: string | null; courier: string | null; fee: number }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [buka, setBuka] = useState(false);
  const [a, setA] = useState(address ?? '');
  const [c, setC] = useState(courier ?? '');
  const [f, setF] = useState(fee > 0 ? String(fee) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function simpan() {
    const v = f === '' ? 0 : Number(f);
    if (!(v >= 0)) return setError('Ongkos kirim tidak boleh minus.');
    setBusy(true); setError(null);
    const { error } = await supabase.rpc('set_sale_shipping', { p_sale: saleId, p_address: a.trim() || null, p_courier: c.trim() || null, p_fee: v });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Data pengiriman belum tersimpan.'));
    toast('Data pengiriman disimpan');
    setBuka(false);
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => { setBuka(true); setError(null); }} className="no-print mb-4 h-12 w-full rounded-xl bg-white text-[14px] font-bold text-biru">
        {address || courier || fee > 0 ? 'Ubah data pengiriman' : 'Tambah data pengiriman (alamat, kurir, ongkir)'}
      </button>
      <Sheet open={buka} title="Data pengiriman" onClose={() => setBuka(false)}>
        <label htmlFor="kr-alamat" className={`${labelCls} mt-2`}>Alamat kirim</label>
        <input id="kr-alamat" value={a} maxLength={200} onChange={(e) => setA(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Jl. Pelabuhan No. 5" />
        <label htmlFor="kr-kurir" className={`${labelCls} mt-4`}>Kurir atau kendaraan</label>
        <input id="kr-kurir" value={c} maxLength={60} onChange={(e) => setC(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Pak Rahman (DD 1234 XY)" />
        <label htmlFor="kr-ongkir" className={`${labelCls} mt-4`}>Ongkos kirim (Rp)</label>
        <input id="kr-ongkir" type="number" inputMode="numeric" min={0} value={f} onChange={(e) => setF(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="0" />
        <p className="mt-2 text-[13px] leading-relaxed text-redam">Hanya tampil di faktur dan surat jalan. Ongkos kirim tidak masuk total nota, omzet, piutang, atau kas.</p>
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={simpan} className={`${btnGreen} mt-5`}>{busy ? 'Menyimpan…' : 'Simpan data pengiriman'}</button>
      </Sheet>
    </>
  );
}
