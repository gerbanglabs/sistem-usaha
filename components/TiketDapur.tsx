'use client';

import { useMemo, useState } from 'react';
import { angka } from '@/lib/format';
import CetakBT from './CetakBT';
import { dokTiket } from '@/lib/dokstruk';

export type BarisTiket = { nama: string; qty: number; note: string; kat: string };

/** Tiket pesanan untuk dapur atau bar. Pilih kategori untuk mencetak per stasiun. */
export default function TiketDapur({ label, waktu, baris, ulang, onCetak, onTutup, onSelesaiBT }: {
  label: string; waktu: string; baris: BarisTiket[]; ulang: boolean; onCetak: () => void; onTutup: () => void; onSelesaiBT?: () => void;
}) {
  const kategori = useMemo(() => [...new Set(baris.map((b) => b.kat))], [baris]);
  const [pilih, setPilih] = useState<string[]>(kategori);
  const tampil = baris.filter((b) => pilih.includes(b.kat));
  const grup = kategori.filter((k) => pilih.includes(k));

  return (
    <div role="dialog" aria-label="Tiket dapur" className="fixed inset-0 z-[65] flex items-end justify-center bg-black/40 no-print-backdrop" onClick={onTutup}>
      <div className="max-h-[92vh] w-full max-w-[560px] overflow-y-auto rounded-t-3xl bg-kertas p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <p className="no-print text-[18px] font-extrabold">Tiket dapur</p>
        {kategori.length > 1 && (
          <div className="no-print mt-2 flex flex-wrap gap-2" role="group" aria-label="Kategori yang dicetak">
            {kategori.map((k) => {
              const on = pilih.includes(k);
              return (
                <button key={k} type="button" aria-pressed={on} onClick={() => setPilih(on ? pilih.filter((x) => x !== k) : [...pilih, k])} className={`h-10 rounded-full px-4 text-[14px] font-bold ${on ? 'bg-tinta text-white' : 'bg-white text-tinta'}`}>{k}</button>
              );
            })}
          </div>
        )}
        <div className="print-area mt-3 rounded-2xl bg-white p-4 font-struk" style={{ maxWidth: '80mm' }}>
          <p className="text-center text-[18px] font-extrabold">{label}</p>
          <p className="text-center text-[12.5px]">{waktu}{ulang ? ' · CETAK ULANG' : ''}</p>
          <div className="mt-2 border-t border-dashed border-tinta pt-2">
            {grup.map((k) => (
              <div key={k} className="mb-2">
                {kategori.length > 1 && <p className="text-[12.5px] font-bold underline">{k}</p>}
                {tampil.filter((b) => b.kat === k).map((b, i) => (
                  <div key={i} className="py-0.5">
                    <p className="text-[16px] font-extrabold">{angka(b.qty)} × {b.nama}</p>
                    {b.note && <p className="pl-5 text-[13.5px]">* {b.note}</p>}
                  </div>
                ))}
              </div>
            ))}
            {tampil.length === 0 && <p className="text-center text-[13px]">Pilih kategori untuk dicetak.</p>}
          </div>
        </div>
        {tampil.length > 0 && <CetakBT kecil dok={dokTiket(label, waktu, ulang, tampil)} onSelesai={onSelesaiBT} />}
        <div className="no-print mt-4 flex gap-2">
          <button type="button" onClick={onTutup} className="h-12 flex-1 rounded-xl bg-white text-[15px] font-bold">Tutup</button>
          <button type="button" disabled={tampil.length === 0} onClick={onCetak} className="h-12 flex-1 rounded-xl bg-biru text-[15px] font-bold text-white disabled:opacity-50">Cetak</button>
        </div>
      </div>
    </div>
  );
}
