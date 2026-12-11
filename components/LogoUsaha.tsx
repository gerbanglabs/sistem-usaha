'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { btnDark, pesanError } from '@/lib/ui';

const MAKS_LEBAR = 200;
const MAKS_KARAKTER = 60000;

/** Kecilkan gambar, ubah ke abu-abu (cocok untuk printer struk), keluarkan PNG data URL. */
async function siapkan(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  let lebar = Math.min(MAKS_LEBAR, bmp.width);
  for (let i = 0; i < 4; i++) {
    const tinggi = Math.max(1, Math.round((bmp.height * lebar) / bmp.width));
    const c = document.createElement('canvas');
    c.width = lebar; c.height = tinggi;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, lebar, tinggi);
    ctx.drawImage(bmp, 0, 0, lebar, tinggi);
    const img = ctx.getImageData(0, 0, lebar, tinggi);
    for (let p = 0; p < img.data.length; p += 4) {
      const g = Math.round(img.data[p] * 0.3 + img.data[p + 1] * 0.59 + img.data[p + 2] * 0.11);
      img.data[p] = img.data[p + 1] = img.data[p + 2] = g;
    }
    ctx.putImageData(img, 0, 0);
    const url = c.toDataURL('image/png');
    if (url.length <= MAKS_KARAKTER) return url;
    lebar = Math.round(lebar * 0.7);
  }
  throw new Error('besar');
}

export default function LogoUsaha({ businessId, logo }: { businessId: string; logo: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function kirim(data: string | null) {
    const { error } = await supabase.rpc('set_logo', { p_business: businessId, p_data: data });
    if (error) throw new Error(terjemahError(error, 'Logo belum tersimpan.'));
  }

  async function pilih(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return setError('Pilih gambar PNG, JPEG, atau WebP.');
    setBusy(true);
    try {
      await kirim(await siapkan(file));
      toast('Logo disimpan'); router.refresh();
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      setError(m === 'besar' ? 'Gambar terlalu rumit. Pakai logo yang lebih sederhana.' : m === 'canvas' || !m ? 'Gambar tidak bisa dibaca. Coba berkas lain.' : m);
    }
    setBusy(false);
    if (ref.current) ref.current.value = '';
  }

  async function hapus() {
    setBusy(true); setError(null);
    try { await kirim(null); toast('Logo dihapus'); router.refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Logo belum dihapus.'); }
    setBusy(false);
  }

  return (
    <fieldset className="space-y-3 rounded-2xl bg-white p-4">
      <legend className="px-1 text-[15px] font-extrabold">Logo di struk dan faktur</legend>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="Logo usaha saat ini" className="mx-auto max-h-24 w-auto" />
      ) : <p className="text-[13px] text-redam">Belum ada logo. Logo dicetak di bagian atas struk dan faktur dalam warna abu-abu.</p>}
      <input ref={ref} id="logo-file" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pilih(e.target.files?.[0])} />
      <div className="flex gap-3">
        <button type="button" disabled={busy} onClick={() => ref.current?.click()} className={btnDark}>{busy ? 'Memproses…' : logo ? 'Ganti logo' : 'Pilih logo'}</button>
        {logo && <button type="button" disabled={busy} onClick={hapus} className="h-14 shrink-0 rounded-2xl bg-white px-5 text-[15px] font-bold text-merah">Hapus</button>}
      </div>
      {error && <p role="alert" className={pesanError}>{error}</p>}
    </fieldset>
  );
}
