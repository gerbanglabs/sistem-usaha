'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';

export default function LupaForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [terkirim, setTerkirim] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent('/sandi-baru?pulih=1')}`,
    });
    setBusy(false);
    const m = (error?.message ?? '').toLowerCase();
    if (m.includes('rate limit') || m.includes('security purposes')) return setError('Terlalu sering mencoba. Tunggu satu menit lalu ulangi.');
    if (m.includes('fetch')) return setError('Tidak bisa terhubung. Periksa internet Anda.');
    // Pesan SAMA untuk email terdaftar maupun tidak, agar tidak bisa dipakai menebak siapa yang punya akun.
    setTerkirim(true);
  }

  if (terkirim) {
    return (
      <div className="mt-6">
        <p role="status" className="rounded-xl bg-daun-muda px-4 py-3 text-[14px] font-semibold text-[#14693F]">
          Jika {email.trim()} terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Buka email itu di perangkat ini. Tautan berlaku sebentar dan sekali pakai.
        </p>
        <Link href="/masuk" className={`${btnPrimary} mt-6 flex items-center justify-center`}>Kembali ke halaman masuk</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6">
      <label htmlFor="email" className={labelCls}>Email akun Anda</label>
      <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="nama@email.com" />
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6`}>{busy ? 'Mengirim…' : 'Kirim tautan'}</button>
      <p className="mt-5 text-center text-[14px] text-redam">Ingat sandinya? <Link href="/masuk" className="font-bold text-biru">Masuk</Link></p>
    </form>
  );
}
