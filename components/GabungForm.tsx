'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Icon from './Icon';
import { btnPrimary, inputBigCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';

export default function GabungForm() {
  const router = useRouter();
  const [kode, setKode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tautan undangan memakai bagian setelah '#', yang tidak pernah dikirim ke server.
  useEffect(() => {
    const h = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (h) {
      setKode(h.toUpperCase().slice(0, 23));
      history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!kode.trim()) return setError('Isi kode undangan dulu.');
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc('accept_invite', { p_code: kode });
    if (error) {
      setError(terjemahError(error));
      setBusy(false);
      return;
    }
    if (!data) {
      setError('Kode tidak valid, sudah dipakai, atau sudah kedaluwarsa. Minta kode baru ke pemilik usaha.');
      setBusy(false);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit}>
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-biru text-white"><Icon name="key" className="h-6 w-6" /></div>
      <h1 className="mt-5 text-[28px] font-extrabold leading-[1.15] tracking-tight">Gabung ke usaha</h1>
      <p className="mt-2 max-w-[36ch] text-[15px] leading-relaxed text-redam">
        Masukkan kode undangan dari pemilik usaha. Kode berlaku sekali pakai.
      </p>
      <label htmlFor="kode" className={`${labelCls} mt-6`}>Kode undangan</label>
      <input
        id="kode"
        value={kode}
        onChange={(e) => setKode(e.target.value.toUpperCase())}
        maxLength={23}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        className={`${inputBigCls} mt-1.5 tracking-wider`}
        placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
      />
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6`}>{busy ? 'Memeriksa…' : 'Gabung'}</button>
    </form>
  );
}
