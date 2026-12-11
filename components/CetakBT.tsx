'use client';

import { useEffect, useMemo, useState } from 'react';
import { encode, keBase64, type Baris, type Lebar } from '@/lib/escpos';
import { btDidukung, cetakBT } from '@/lib/printBT';
import { useToast } from './Toast';

const K_LEBAR = 'bt-lebar', K_POTONG = 'bt-potong';
const baca = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const simpan = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* penyimpanan diblokir: abaikan */ } };

/** Cetak langsung ke printer thermal: Bluetooth (BLE) dari browser, atau lewat aplikasi RawBT di Android. */
export default function CetakBT({ dok, onSelesai, kecil = false }: { dok: Baris[]; onSelesai?: () => void; kecil?: boolean }) {
  const toast = useToast();
  const [lebar, setLebar] = useState<Lebar>(32);
  const [potong, setPotong] = useState(false);
  const [bt, setBt] = useState(false);
  const [android, setAndroid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLebar(baca(K_LEBAR) === '48' ? 48 : 32);
    setPotong(baca(K_POTONG) === '1');
    setBt(btDidukung());
    setAndroid(/android/i.test(navigator.userAgent));
  }, []);

  const data = useMemo(() => encode(dok, lebar, { potong }), [dok, lebar, potong]);

  async function cetak() {
    setBusy(true); setError(null);
    try { await cetakBT(data); toast('Struk dikirim ke printer'); onSelesai?.(); }
    catch (e) { setError((e as Error).message || 'Belum berhasil mencetak.'); }
    finally { setBusy(false); }
  }

  return (
    <div className={`no-print rounded-2xl bg-white p-4 ${kecil ? 'mt-3' : 'mt-4'}`} data-cetak-bt>
      <p className="text-[15px] font-bold">Cetak ke printer thermal</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px]">
        <label className="flex items-center gap-2">Lebar kertas
          <select value={lebar} onChange={(e) => { const v = Number(e.target.value) as Lebar; setLebar(v); simpan(K_LEBAR, String(v)); }} className="h-10 rounded-lg border border-garis bg-white px-2 font-bold">
            <option value={32}>58 mm</option><option value={48}>80 mm</option>
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={potong} onChange={(e) => { setPotong(e.target.checked); simpan(K_POTONG, e.target.checked ? '1' : '0'); }} className="h-5 w-5" />Printer punya pemotong</label>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        <button type="button" disabled={busy || !bt} onClick={cetak} className="h-12 rounded-xl bg-biru text-[15px] font-bold text-white disabled:bg-[#B9C2D4]">{busy ? 'Mengirim…' : 'Cetak lewat Bluetooth'}</button>
        {android && <a href={`rawbt:base64,${keBase64(data)}`} className="flex h-12 items-center justify-center rounded-xl bg-garis text-[15px] font-bold" data-rawbt>Cetak lewat aplikasi RawBT</a>}
      </div>
      {!bt && <p className="mt-2 text-[13px] leading-relaxed text-redam">Bluetooth langsung hanya ada di Chrome atau Edge (Android, Windows, Mac) lewat HTTPS. iPhone dan iPad belum didukung; pakai tombol Cetak biasa.</p>}
      {error && <p role="alert" className="mt-2 rounded-xl bg-merah-muda px-3 py-2 text-[13px] font-semibold text-[#A42A1E]">{error}</p>}
      <p className="mt-2 text-[12px] leading-relaxed text-redam">Hanya printer Bluetooth jenis BLE yang bisa langsung. Printer lama (Bluetooth klasik) bisa dipakai lewat aplikasi RawBT. Logo tidak ikut tercetak di mode ini.</p>
    </div>
  );
}
