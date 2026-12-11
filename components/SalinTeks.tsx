'use client';
import { useState } from 'react';

export default function SalinTeks({ teks, label = 'Salin' }: { teks: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(teks); setOk(true); setTimeout(() => setOk(false), 1800); } catch { /* izin clipboard ditolak */ } }}
      className="h-9 shrink-0 rounded-lg bg-biru-muda px-3 text-[13px] font-bold text-biru">
      {ok ? 'Tersalin' : label}
    </button>
  );
}
