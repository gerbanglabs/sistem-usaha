'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './Toast';
import { terjemahError } from '@/lib/errors';
import { angka, rp } from '@/lib/format';

export type PesananQr = {
  id: string; number: string; table_label: string | null; customer_name: string | null; note: string | null; est_total: number; created_at: string;
  items: { name: string; qty: number; note: string | null }[];
};

/** Antrean pesanan dari QR. Diperbarui sendiri tiap 15 detik selama layar terbuka dan ada internet. */
export default function PesananMasuk({ rows }: { rows: PesananQr[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) router.refresh(); }, 15000);
    return () => clearInterval(t);
  }, [router]);

  async function terima(o: PesananQr) {
    setBusy(o.id);
    const { error } = await supabase.rpc('accept_self_order', { p_id: o.id });
    setBusy(null);
    if (error) { toast(terjemahError(error, 'Pesanan belum bisa diterima.')); router.refresh(); return; }
    toast('Diterima. Ada di daftar pesanan terbuka'); router.refresh();
  }
  async function tolak(o: PesananQr) {
    const alasan = window.prompt('Alasan menolak (boleh kosong), mis. menu habis', '');
    if (alasan === null) return;
    setBusy(o.id);
    const { error } = await supabase.rpc('reject_self_order', { p_id: o.id, p_reason: alasan.trim() || null });
    setBusy(null);
    if (error) { toast(terjemahError(error, 'Belum berhasil.')); router.refresh(); return; }
    toast('Pesanan ditolak'); router.refresh();
  }

  if (rows.length === 0) return null;
  return (
    <section aria-label="Pesanan masuk dari QR" className="no-print mx-5 mb-3 rounded-2xl bg-kuning-muda p-3" data-pesanan-masuk>
      <p className="text-[15px] font-extrabold text-[#6B4E00]">Pesanan masuk dari QR ({rows.length})</p>
      <ul className="mt-2 space-y-2">
        {rows.map((o) => (
          <li key={o.id} className="rounded-xl bg-white p-3" data-qr={o.number}>
            <p className="text-[15px] font-bold">{[o.table_label && `Meja ${o.table_label}`, o.customer_name, o.number].filter(Boolean).join(' · ')}</p>
            <p className="text-[13px] text-redam">{o.items.map((i) => `${angka(i.qty)} ${i.name}${i.note ? ` (${i.note})` : ''}`).join(', ')}</p>
            {o.note && <p className="text-[13px] italic">“{o.note}”</p>}
            <p className="num text-[13px] text-redam">Perkiraan {rp(Number(o.est_total))}</p>
            <div className="mt-2 flex gap-4 text-[14px] font-bold">
              <button type="button" disabled={busy === o.id} onClick={() => terima(o)} className="text-daun">Terima</button>
              <button type="button" disabled={busy === o.id} onClick={() => tolak(o)} className="text-merah">Tolak</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
