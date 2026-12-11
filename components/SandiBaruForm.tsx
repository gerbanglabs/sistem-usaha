'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';

/** Aturan sandi di sisi aplikasi (Supabase tetap menegakkan batas minimumnya sendiri). */
export function cekSandi(s: string): string | null {
  if (s.length < 10) return 'Kata sandi minimal 10 karakter.';
  if (s.length > 72) return 'Kata sandi maksimal 72 karakter.';
  if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s)) return 'Kata sandi harus memuat huruf dan angka.';
  if (/^(.)\1+$/.test(s) || /^(0123456789|1234567890|abcdefghij|password|kata\s?sandi)/i.test(s)) return 'Kata sandi terlalu mudah ditebak.';
  return null;
}

export default function SandiBaruForm({ email, pulih }: { email: string; pulih: boolean }) {
  const router = useRouter();
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selesai, setSelesai] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const c = cekSandi(baru);
    if (c) return setError(c);
    if (baru !== ulang) return setError('Pengulangan kata sandi tidak sama.');
    setBusy(true);
    const supabase = createClient();

    // Ganti sandi dari dalam aplikasi: buktikan dulu bahwa pemegang perangkat tahu sandi lama,
    // supaya sesi yang dicuri tidak bisa langsung mengunci pemilik akun.
    if (!pulih) {
      const { error: e1 } = await supabase.auth.signInWithPassword({ email, password: lama });
      if (e1) {
        setBusy(false);
        return setError(/fetch/i.test(e1.message) ? 'Tidak bisa terhubung. Periksa internet Anda.' : 'Kata sandi saat ini salah.');
      }
    }
    const { error: e2 } = await supabase.auth.updateUser({ password: baru });
    if (e2) {
      setBusy(false);
      const m = e2.message.toLowerCase();
      return setError(
        m.includes('different from the old') ? 'Kata sandi baru harus berbeda dari yang lama.'
        : m.includes('password should') || m.includes('weak') ? 'Kata sandi terlalu lemah. Pakai yang lebih panjang dan unik.'
        : m.includes('fetch') ? 'Tidak bisa terhubung. Periksa internet Anda.'
        : 'Kata sandi belum bisa diganti. Coba lagi.',
      );
    }
    // Keluarkan perangkat lain yang masih memakai sandi lama
    await supabase.auth.signOut({ scope: 'others' });
    setBusy(false);
    setSelesai(true);
    setTimeout(() => { router.replace('/'); router.refresh(); }, 1200);
  }

  if (selesai) {
    return <p role="status" className="mt-6 rounded-xl bg-daun-muda px-4 py-3 text-[14px] font-semibold text-[#14693F]">Kata sandi sudah diganti. Perangkat lain otomatis dikeluarkan.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="mt-6">
      {!pulih && (
        <>
          <label htmlFor="lama" className={labelCls}>Kata sandi saat ini</label>
          <input id="lama" type="password" required autoComplete="current-password" value={lama} onChange={(e) => setLama(e.target.value)} className={`${inputCls} mt-1.5`} />
        </>
      )}
      <label htmlFor="baru" className={`${labelCls} ${pulih ? '' : 'mt-4'}`}>Kata sandi baru</label>
      <input id="baru" type="password" required autoComplete="new-password" value={baru} onChange={(e) => setBaru(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Minimal 10 karakter, huruf dan angka" />
      <label htmlFor="ulang" className={`${labelCls} mt-4`}>Ulangi kata sandi baru</label>
      <input id="ulang" type="password" required autoComplete="new-password" value={ulang} onChange={(e) => setUlang(e.target.value)} className={`${inputCls} mt-1.5`} />
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6`}>{busy ? 'Menyimpan…' : 'Simpan kata sandi baru'}</button>
    </form>
  );
}
