import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { getContext } from '@/lib/session';
import { rp, tanggalWaktu } from '@/lib/format';

export const metadata: Metadata = { title: 'Riwayat nota' };

const STATUS: Record<string, [string, string]> = {
  selesai: ['Lunas', 'bg-daun-muda text-[#14693F]'],
  tempo: ['Tempo', 'bg-biru-muda text-biru'],
  batal: ['Batal', 'bg-[#E6E9F0] text-redam'],
};

export default async function RiwayatPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams;
  const limit = Math.min(Math.max(Number(n) || 30, 30), 300);
  const { supabase, business } = await getContext();
  const { data } = await supabase
    .from('sales')
    .select('id, number, total, status, method, created_at, customers(name)')
    .eq('business_id', business.id)
    .order('created_at', { ascending: false })
    .limit(limit + 1);
  const rows = (data ?? []) as unknown as { id: string; number: string; total: number; status: string; method: string; created_at: string; customers: { name: string } | null }[];
  const more = rows.length > limit;

  return (
    <>
      <PageHeader title="Riwayat nota" />
      <div className="px-5">
        {rows.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-[15px] text-redam">Belum ada nota. Transaksi pertama akan muncul di sini.</p>
        ) : (
          <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
            {rows.slice(0, limit).map((r) => {
              const [label, tone] = STATUS[r.status] ?? STATUS.selesai;
              return (
                <Link key={r.id} href={`/struk/${r.id}`} className="flex items-center gap-3 px-4 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold">{r.number}{r.customers ? ` · ${r.customers.name}` : ''}</span>
                    <span className="block text-[13px] text-redam">{tanggalWaktu(r.created_at, business.timezone)} · {r.method.toUpperCase()}</span>
                  </span>
                  <span className="text-right">
                    <span className={`num block text-[16px] font-extrabold ${r.status === 'batal' ? 'text-redam line-through' : ''}`}>{rp(r.total)}</span>
                    <span className={`mt-0.5 inline-block rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ${tone}`}>{label}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
        {more && (
          <Link href={`/riwayat?n=${limit + 30}`} className="mt-4 flex h-12 items-center justify-center rounded-xl bg-white text-[14px] font-bold">Tampilkan lebih banyak</Link>
        )}
      </div>
    </>
  );
}
