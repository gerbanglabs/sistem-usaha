import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import TagihMassal, { type TagihRow } from '@/components/TagihMassal';
import { getContext, bisaKelola } from '@/lib/session';

export const metadata: Metadata = { title: 'Tagih piutang' };

export default async function TagihPage() {
  const { supabase, business, role } = await getContext();
  if (!bisaKelola(role)) redirect('/uang');
  const { data } = await supabase
    .from('sales')
    .select('id, number, total, paid, due_date, customers(id, name, phone)')
    .eq('business_id', business.id).eq('status', 'tempo')
    .order('due_date', { ascending: true, nullsFirst: false }).limit(1000);
  const rows: TagihRow[] = ((data ?? []) as unknown as { id: string; number: string; total: number; paid: number; due_date: string | null; customers: { id: string; name: string; phone: string | null } | null }[]).map((r) => ({
    id: r.id, number: r.number, sisa: Number(r.total) - Number(r.paid), due_date: r.due_date,
    cust_id: r.customers?.id ?? 'x', name: r.customers?.name ?? 'Tanpa nama', phone: r.customers?.phone ?? null,
  }));
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/uang" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Tagih piutang</h1>
        <p className="pb-3 text-[14px] leading-relaxed text-redam">Satu pesan WhatsApp per pelanggan berisi semua nota yang belum lunas. Pesan dibuka di WhatsApp Anda, dan Anda yang menekan kirim.</p>
      </div>
      <TagihMassal rows={rows} timeZone={business.timezone} namaUsaha={business.name} />
    </>
  );
}
