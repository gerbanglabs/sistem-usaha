'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import { pilihUsaha } from '@/app/(app)/lainnya/actions';
import { BIZ, BIZ_ORDER, TIMEZONES } from '@/lib/biz';
import type { BizType } from '@/lib/types';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

export default function CabangBaru({ tipeAwal, zonaAwal, penuh }: { tipeAwal: BizType; zonaAwal: string; penuh: boolean }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [type, setType] = useState<BizType>(tipeAwal);
  const [tz, setTz] = useState(zonaAwal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Isi nama cabang dulu.');
    setBusy(true); setError(null);
    const { data: id, error } = await createClient().rpc('create_business', { p_name: name.trim(), p_type: type, p_timezone: tz });
    if (error || !id) {
      setBusy(false);
      return setError(terjemahError(error, 'Cabang belum bisa dibuat. Coba lagi.'));
    }
    const fd = new FormData();
    fd.set('id', String(id));
    await pilihUsaha(fd);
    router.push('/langganan');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-5 pb-8">
      <div>
        <label htmlFor="cb-nama" className={labelCls}>Nama cabang</label>
        <input id="cb-nama" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Contoh: Gudang Pusat, Cabang Panakkukang" />
      </div>
      <div>
        <p className={labelCls}>Jenis usaha</p>
        <div className="mt-1.5"><Seg items={BIZ_ORDER.map((k) => [k, BIZ[k].label] as [string, string])} value={type} onChange={(v) => setType(v as BizType)} /></div>
      </div>
      <div>
        <p className={labelCls}>Zona waktu</p>
        <div className="mt-1.5"><Seg items={TIMEZONES as [string, string][]} value={tz} onChange={setTz} /></div>
      </div>
      <p className="rounded-xl bg-kuning-muda p-3 text-[13.5px] leading-relaxed">Cabang tambahan tidak mendapat masa coba gratis. Cabang baru langsung dalam mode baca-saja sampai Anda mengaktifkan paketnya di menu Langganan.</p>
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy || penuh} className={btnPrimary}>{penuh ? 'Batas 5 usaha tercapai' : busy ? 'Membuat…' : 'Buat cabang'}</button>
    </form>
  );
}
