import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import { getContext, bisaKelola } from '@/lib/session';
import { ringkasAktivitas } from '@/lib/aktivitas';
import { tanggalWaktu } from '@/lib/format';

export const metadata: Metadata = { title: 'Jejak aktivitas' };

type Row = { id: string; created_at: string; email: string | null; action: string; detail: Record<string, unknown> };

export default async function AktivitasPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const { data } = await supabase.rpc('list_activity', { p_business: business.id, p_limit: 100 });
  const rows = (data ?? []) as Row[];
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Jejak aktivitas</h1>
        <p className="pb-4 text-[14px] text-redam">Siapa melakukan apa. Catatan ini tidak bisa diubah atau dihapus. Menampilkan 100 terbaru.</p>
      </div>
      <div className="px-5 pb-8">
        {rows.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada aktivitas penting yang tercatat.</p>
        ) : (
          <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
            {rows.map((r) => {
              const t = ringkasAktivitas(r.action, r.detail ?? {});
              return (
                <div key={r.id} className="px-4 py-3.5">
                  <p className="text-[15px] font-bold">{t.judul}</p>
                  {t.detail && <p className="text-[14px] text-redam">{t.detail}</p>}
                  <p className="mt-0.5 text-[12.5px] text-redam">{tanggalWaktu(r.created_at, business.timezone)} · {r.email ?? 'sistem'}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
