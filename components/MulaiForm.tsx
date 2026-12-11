'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Icon from './Icon';
import Seg from './Seg';
import { BIZ, BIZ_ORDER, TIMEZONES } from '@/lib/biz';
import { SAMPLES } from '@/lib/samples';
import type { BizType } from '@/lib/types';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

export default function MulaiForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [type, setType] = useState<BizType>('retail');
  const [tz, setTz] = useState('Asia/Jakarta');
  const [contoh, setContoh] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const info = BIZ[type];
  const adaContoh = !!SAMPLES[type];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Isi nama usaha dulu.');
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();

    const { data: id, error: e1 } = await supabase.rpc('create_business', {
      p_name: name.trim(),
      p_type: type,
      p_timezone: tz,
    });
    if (e1 || !id) {
      setError(terjemahError(e1, 'Usaha belum bisa dibuat. Coba lagi.'));
      setBusy(false);
      return;
    }

    const samples = SAMPLES[type];
    if (contoh && samples) {
      const { data: cats } = await supabase.from('categories').select('id, name').eq('business_id', id);
      const catId = new Map((cats ?? []).map((c) => [c.name as string, c.id as string]));
      const { data: prods, error: e2 } = await supabase
        .from('products')
        .insert(
          samples.map((s) => ({
            business_id: id,
            category_id: catId.get(s.category) ?? null,
            name: s.name,
            price: s.price,
            cost: s.cost,
            unit: info.unit,
            track_stock: info.tracksStock,
            min_stock: s.min ?? 0,
          })),
        )
        .select('id, name');
      if (!e2 && prods && info.tracksStock) {
        await Promise.all(
          prods.map((p) => {
            const s = samples.find((x) => x.name === p.name);
            return s?.stock
              ? supabase.rpc('adjust_stock', { p_product: p.id, p_kind: 'masuk', p_qty: s.stock, p_note: 'Stok awal contoh' })
              : null;
          }),
        );
      }
    }

    router.replace('/');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit}>
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-biru text-white">
        <Icon name="store" className="h-6 w-6" />
      </div>
      <h1 className="mt-5 text-[28px] font-extrabold leading-[1.15] tracking-tight">Usaha Anda jenis apa?</h1>
      <p className="mt-2 max-w-[34ch] text-[15px] leading-relaxed text-redam">
        Menu dan istilah menyesuaikan jenis usaha. Bisa diubah nanti.
      </p>

      <label htmlFor="nama" className={`${labelCls} mt-6`}>Nama usaha</label>
      <input id="nama" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={`${inputCls} mt-1.5`} placeholder="Contoh: Toko Berkah" />

      <div className="mt-5 grid grid-cols-2 gap-3">
        {BIZ_ORDER.map((k) => {
          const on = type === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => setType(k)}
              className={`flex h-28 flex-col justify-between rounded-2xl p-4 text-left ${on ? 'bg-biru text-white' : 'bg-white text-tinta'}`}
            >
              <span className={on ? 'text-white' : 'text-biru'}>
                <Icon name={BIZ[k].icon} className="h-7 w-7" />
              </span>
              <span className="text-[16px] font-extrabold">{BIZ[k].label}</span>
            </button>
          );
        })}
      </div>
      {!info.supported && (
        <p className="mt-3 rounded-xl bg-kuning-muda px-4 py-3 text-[13px] font-semibold text-[#6B4E00]">
          Fitur khusus {info.label.toLowerCase()} menyusul. Untuk sekarang Anda memakai kasir, stok, uang, dan laporan umum.
        </p>
      )}

      <p className={`${labelCls} mt-6`}>Zona waktu</p>
      <div className="mt-1.5">
        <Seg items={TIMEZONES as [string, string][]} value={tz} onChange={setTz} />
      </div>

      {adaContoh && (
        <label className="mt-5 flex items-center gap-3 rounded-xl bg-white px-4 py-3.5">
          <input type="checkbox" checked={contoh} onChange={(e) => setContoh(e.target.checked)} className="h-5 w-5 accent-biru" />
          <span className="text-[15px] font-semibold">Isi dengan contoh {info.itemL} agar bisa langsung dicoba</span>
        </label>
      )}

      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6`}>
        {busy ? 'Menyiapkan usaha…' : 'Mulai pakai'}
      </button>
    </form>
  );
}
