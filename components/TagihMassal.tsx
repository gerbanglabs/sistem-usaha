'use client';

import { useMemo, useState } from 'react';
import { rp, selisihHari, tglPendek, waLink } from '@/lib/format';

export type TagihRow = { id: string; number: string; sisa: number; due_date: string | null; cust_id: string; name: string; phone: string | null };

export default function TagihMassal({ rows, timeZone, namaUsaha }: { rows: TagihRow[]; timeZone: string; namaUsaha: string }) {
  const [hanyaLewat, setHanyaLewat] = useState(true);
  const grup = useMemo(() => {
    const m = new Map<string, { name: string; phone: string | null; nota: TagihRow[] }>();
    for (const r of rows) {
      if (hanyaLewat && !(r.due_date && selisihHari(r.due_date, timeZone) <= 0)) continue;
      const g = m.get(r.cust_id) ?? { name: r.name, phone: r.phone, nota: [] };
      g.nota.push(r); m.set(r.cust_id, g);
    }
    return [...m.entries()].map(([id, g]) => ({ id, ...g, total: g.nota.reduce((s, n) => s + n.sisa, 0) })).sort((a, b) => b.total - a.total);
  }, [rows, hanyaLewat, timeZone]);

  const pesan = (g: (typeof grup)[number]) =>
    `Halo ${g.name}, ini dari ${namaUsaha}. Mengingatkan tagihan yang belum lunas:\n` +
    g.nota.map((n) => `- ${n.number}: ${rp(n.sisa)}${n.due_date ? ` (jatuh tempo ${tglPendek(n.due_date)})` : ''}`).join('\n') +
    `\nTotal ${rp(g.total)}. Terima kasih.`;

  return (
    <div className="px-5 pb-8">
      <label className="flex min-h-12 items-center gap-3 rounded-xl bg-white px-4 text-[15px] font-semibold">
        <input type="checkbox" checked={hanyaLewat} onChange={(e) => setHanyaLewat(e.target.checked)} className="h-5 w-5" />
        Hanya yang sudah jatuh tempo
      </label>
      <p className="mt-3 text-[14px] text-redam">{grup.length} pelanggan · total {rp(grup.reduce((s, g) => s + g.total, 0))}</p>
      <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
        {grup.length === 0 && <p className="p-6 text-center text-[15px] text-redam">Tidak ada tagihan yang perlu diingatkan.</p>}
        {grup.map((g) => (
          <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-3.5" data-tagih={g.name}>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold">{g.name}</p>
              <p className="text-[13px] text-redam">{g.nota.length} nota{g.phone ? '' : ' · belum ada nomor WhatsApp'}</p>
            </div>
            <div className="text-right">
              <p className="num font-extrabold">{rp(g.total)}</p>
              {g.phone && <a href={waLink(g.phone, pesan(g))} target="_blank" rel="noopener noreferrer" className="text-[13px] font-bold text-daun">Kirim WhatsApp</a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
