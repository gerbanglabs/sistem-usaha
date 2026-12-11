'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';

type Awal = { slug: string; enabled: boolean; excluded: string[]; welcome: string | null; require_table: boolean } | null;

export default function MenuQrAtur({ businessId, namaUsaha, situs, awal, produk }: {
  businessId: string; namaUsaha: string; situs: string; awal: Awal; produk: { id: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [aktif, setAktif] = useState(awal?.enabled ?? false);
  const [sembunyi, setSembunyi] = useState<string[]>(awal?.excluded ?? []);
  const [sambutan, setSambutan] = useState(awal?.welcome ?? '');
  const [wajibMeja, setWajibMeja] = useState(awal?.require_table ?? false);
  const [slug, setSlug] = useState<string | null>(awal?.slug ?? null);
  const [meja, setMeja] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bersih, setBersih] = useState(false);

  const alamat = slug ? `${situs}/menu/${slug}${meja.trim() ? `?meja=${encodeURIComponent(meja.trim())}` : ''}` : null;
  useEffect(() => {
    if (!alamat || !aktif) { setQr(null); return; }
    QRCode.toDataURL(alamat, { margin: 1, width: 480, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(null));
  }, [alamat, aktif]);

  async function simpan(ganti = false) {
    setBusy(true); setError(null);
    const { data, error } = await supabase.rpc('save_menu_settings', {
      p_business: businessId, p_enabled: aktif, p_excluded: sembunyi, p_welcome: sambutan.trim() || null, p_require_table: wajibMeja, p_regen: ganti,
    });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Pengaturan belum tersimpan.'));
    setSlug(String(data));
    toast(ganti ? 'Tautan baru dibuat. QR lama tidak berlaku lagi' : 'Pengaturan menu QR disimpan');
    router.refresh();
  }

  async function bersihkan() {
    setBusy(true);
    const { data, error } = await supabase.rpc('reject_all_self_orders', { p_business: businessId });
    setBusy(false); setBersih(false);
    if (error) return toast(terjemahError(error, 'Belum berhasil.'));
    toast(`${data ?? 0} pesanan di antrean dibersihkan`);
  }

  return (
    <div className="px-5 pb-10">
      <div className="no-print space-y-4 rounded-2xl bg-white p-4">
        <label className="flex items-center justify-between gap-3 text-[16px] font-extrabold">
          Pesan lewat QR aktif
          <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} className="h-6 w-6" />
        </label>
        <div>
          <label htmlFor="mq-sambut" className={labelCls}>Kalimat sambutan (kalau mau)</label>
          <input id="mq-sambut" value={sambutan} maxLength={200} onChange={(e) => setSambutan(e.target.value)} className={`${inputCls} mt-1`} placeholder="Mis. Terima kasih sudah mampir" />
        </div>
        <label className="flex items-center justify-between gap-3 text-[15px] font-bold">
          Pelanggan wajib mengisi nomor meja
          <input type="checkbox" checked={wajibMeja} onChange={(e) => setWajibMeja(e.target.checked)} className="h-6 w-6" />
        </label>
        <details>
          <summary className="cursor-pointer text-[15px] font-bold">Sembunyikan dari menu ({sembunyi.length})</summary>
          <div className="mt-2 max-h-64 divide-y divide-garis overflow-y-auto rounded-xl border border-garis">
            {produk.map((p) => (
              <label key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[14px]">
                {p.name}
                <input type="checkbox" checked={sembunyi.includes(p.id)} onChange={(e) => setSembunyi((s) => e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id))} className="h-5 w-5" />
              </label>
            ))}
          </div>
        </details>
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={() => simpan(false)} className={btnPrimary}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
      </div>

      {alamat && aktif && (
        <div className="mt-4 rounded-2xl bg-white p-4">
          <div className="no-print">
            <label htmlFor="mq-meja" className={labelCls}>QR untuk satu meja (kalau mau)</label>
            <input id="mq-meja" value={meja} maxLength={20} onChange={(e) => setMeja(e.target.value)} className={`${inputCls} mt-1`} placeholder="Mis. 7. Kosongkan untuk QR umum" />
          </div>
          <div className="print-area mt-4 text-center">
            <p className="text-[20px] font-extrabold">{namaUsaha}</p>
            {meja.trim() && <p className="text-[16px] font-bold">Meja {meja.trim()}</p>}
            {qr && /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt="Kode QR menu" className="mx-auto mt-2 h-60 w-60" />}
            <p className="mt-1 text-[14px] font-bold">Pindai untuk melihat menu dan memesan</p>
          </div>
          <p className="no-print mt-3 break-all text-[12px] text-redam" data-alamat-menu>{alamat}</p>
          <div className="no-print mt-3 flex gap-2">
            <button type="button" onClick={() => window.print()} className="h-12 flex-1 rounded-xl bg-biru text-[15px] font-bold text-white">Cetak QR</button>
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(alamat); toast('Tautan disalin'); } catch { toast('Tidak bisa menyalin. Salin tautan di atas secara manual'); } }} className="h-12 flex-1 rounded-xl bg-garis text-[15px] font-bold">Salin tautan</button>
          </div>
        </div>
      )}

      {slug && (
        <div className="no-print mt-4 space-y-2 rounded-2xl bg-white p-4 text-[14px]">
          <p className="font-bold">Bila QR disalahgunakan</p>
          <p className="leading-relaxed text-redam">Siapa pun yang memegang QR bisa mengirim pesanan ke antrean, tetapi tidak ada yang tercatat sebagai penjualan sebelum kasir menerimanya. Jika ada pesanan iseng, bersihkan antrean atau buat tautan baru (QR lama langsung mati dan perlu dicetak ulang).</p>
          <div className="flex gap-4 pt-1 font-bold">
            <button type="button" disabled={busy} onClick={() => setBersih(true)} className="text-merah">Bersihkan antrean</button>
            <button type="button" disabled={busy} onClick={() => simpan(true)} className="text-merah">Buat tautan baru</button>
          </div>
          {bersih && (
            <p role="alertdialog" className="rounded-xl bg-merah-muda p-3 text-[#A42A1E]">Semua pesanan yang belum diproses ditolak. Lanjutkan?
              <span className="ml-3 inline-flex gap-4 font-bold"><button type="button" onClick={bersihkan}>Ya, bersihkan</button><button type="button" onClick={() => setBersih(false)}>Batal</button></span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
