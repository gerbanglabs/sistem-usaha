'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';
import { cekSandi } from './SandiBaruForm';

function terjemah(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Email atau kata sandi salah.';
  if (m.includes('already registered')) return 'Email ini sudah terdaftar. Silakan masuk.';
  if (m.includes('email not confirmed')) return 'Email belum dikonfirmasi. Buka tautan di email Anda dulu.';
  if (m.includes('password should be')) return 'Kata sandi terlalu pendek atau lemah.';
  if (m.includes('rate limit')) return 'Terlalu sering mencoba. Tunggu sebentar lalu ulangi.';
  if (m.includes('fetch')) return 'Tidak bisa terhubung. Periksa internet Anda.';
  return msg;
}

export default function AuthForm({ mode }: { mode: 'masuk' | 'daftar' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const daftar = mode === 'daftar';
  const tautanRusak = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('galat') === 'tautan';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (daftar) {
      const c = cekSandi(password);
      if (c) return setError(c);
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    const supabase = createClient();
    if (daftar) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: `${location.origin}/auth/callback` },
      });
      if (error) setError(terjemah(error.message));
      else if (!data.session) setInfo(`Kami mengirim tautan konfirmasi ke ${email.trim()}. Buka email itu, lalu masuk.`);
      else {
        router.replace('/');
        router.refresh();
        return;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setError(terjemah(error.message));
      else {
        router.replace('/');
        router.refresh();
        return;
      }
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className="mt-6">
      <label htmlFor="email" className={labelCls}>Email</label>
      <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="nama@email.com" />

      <label htmlFor="password" className={`${labelCls} mt-4`}>Kata sandi</label>
      <input
        id="password" type="password" required minLength={daftar ? 10 : undefined}
        autoComplete={daftar ? 'new-password' : 'current-password'}
        value={password} onChange={(e) => setPassword(e.target.value)}
        className={`${inputCls} mt-1.5`} placeholder={daftar ? 'Minimal 10 karakter, huruf dan angka' : 'Kata sandi Anda'}
      />

      {!daftar && <p className="mt-2 text-right text-[14px]"><Link href="/lupa" className="font-bold text-biru">Lupa kata sandi?</Link></p>}

      {tautanRusak && !error && <p role="alert" className={pesanError}>Tautan dari email sudah kedaluwarsa atau sudah dipakai. Minta tautan baru.</p>}
      {error && <p role="alert" className={pesanError}>{error}</p>}
      {info && <p role="status" className="mt-3 rounded-xl bg-daun-muda px-4 py-3 text-[14px] font-semibold text-[#14693F]">{info}</p>}

      {daftar && (
        <p className="mt-4 text-[13.5px] leading-relaxed text-redam">
          Gratis 14 hari, tanpa kartu kredit. Dengan membuat akun, Anda setuju dengan <Link href="/syarat" className="font-bold text-biru underline">Syarat penggunaan</Link> dan <Link href="/privasi" className="font-bold text-biru underline">Kebijakan privasi</Link>.
        </p>
      )}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6`}>
        {busy ? 'Memproses…' : daftar ? 'Buat akun' : 'Masuk'}
      </button>

      <p className="mt-5 text-center text-[14px] text-redam">
        {daftar ? 'Sudah punya akun? ' : 'Belum punya akun? '}
        <Link href={daftar ? '/masuk' : '/daftar'} className="font-bold text-biru">
          {daftar ? 'Masuk' : 'Daftar gratis'}
        </Link>
      </p>
    </form>
  );
}
