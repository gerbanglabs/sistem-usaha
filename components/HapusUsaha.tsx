'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { terjemahError } from '@/lib/errors';
import { inputCls, labelCls, pesanError } from '@/lib/ui';

export default function HapusUsaha({ businessId, name }: { businessId: string; name: string }) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [ketik, setKetik] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function hapus() {
    setSibuk(true);
    setError(null);
    const { error } = await createClient().rpc('delete_business', { p_business: businessId, p_confirm: ketik });
    if (error) {
      setError(terjemahError(error));
      setSibuk(false);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <section className="rounded-2xl border border-merah/30 bg-white p-4">
      <h2 className="text-[16px] font-extrabold text-merah">Hapus usaha</h2>
      {!buka ? (
        <>
          <p className="mt-1 text-[14px] text-redam">Menghapus usaha ini beserta seluruh nota, stok, kas, dan pelanggan secara permanen.</p>
          <button type="button" onClick={() => setBuka(true)} className="mt-3 h-11 rounded-xl bg-merah-muda px-4 text-[14px] font-bold text-merah">Hapus usaha ini…</button>
        </>
      ) : (
        <div className="mt-2">
          <p className="text-[14px] leading-relaxed">
            Semua data <b>{name}</b> akan dihapus permanen dan <b>tidak bisa dipulihkan</b>. Sisa langganan tidak dikembalikan dan masa coba tidak diulang. Unduh cadangan dulu bila perlu:{' '}
            <a href="/api/export/semua" className="font-bold text-biru underline">cadangan lengkap (Excel)</a>.
          </p>
          <label htmlFor="hapus-nama" className={`${labelCls} mt-3 block`}>Ketik nama usaha untuk melanjutkan</label>
          <input id="hapus-nama" value={ketik} onChange={(e) => setKetik(e.target.value)} className={`${inputCls} mt-1.5`} placeholder={name} autoComplete="off" />
          {error && <p role="alert" className={pesanError}>{error}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={sibuk || ketik.trim() !== name} onClick={hapus} className="h-12 flex-1 rounded-xl bg-merah text-[15px] font-bold text-white disabled:bg-[#B9C2D4]">{sibuk ? 'Menghapus…' : 'Hapus permanen'}</button>
            <button type="button" onClick={() => { setBuka(false); setKetik(''); setError(null); }} className="h-12 rounded-xl bg-kertas px-4 text-[14px] font-bold">Batal</button>
          </div>
        </div>
      )}
    </section>
  );
}
