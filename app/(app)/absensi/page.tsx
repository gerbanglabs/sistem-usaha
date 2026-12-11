import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import AbsensiPanel, { type RekapAbsen, type ShiftAbsen } from '@/components/AbsensiPanel';
import { getContext, bisaKelola } from '@/lib/session';
import { rentang } from '@/lib/waktu';

export const metadata: Metadata = { title: 'Absensi' };

export default async function AbsensiPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const pilih = ['hari', 'minggu', 'bulan', 'lalu'].includes(r ?? '') ? (r as string) : 'bulan';
  const { supabase, business, role, user } = await getContext();
  const { dari, sampai } = rentang(pilih, business.timezone);
  const [rek, shf, buka] = await Promise.all([
    supabase.rpc('rpt_absensi', { p_business: business.id, p_from: dari, p_to: sampai }),
    supabase.rpc('list_attendance', { p_business: business.id, p_from: dari, p_to: sampai }),
    supabase.rpc('list_attendance', { p_business: business.id, p_from: rentang('minggu', business.timezone).dari, p_to: rentang('hari', business.timezone).sampai }),
  ]);
  const saya = ((buka.data ?? []) as ShiftAbsen[]).find((s) => s.user_id === user.id && s.clock_out === null && !s.lupa) ?? null;
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Absensi</h1>
        <p className="pb-3 text-[14px] leading-relaxed text-redam">Tekan Masuk saat mulai kerja dan Pulang saat selesai. Jam dicatat oleh server, jadi tidak bisa diubah dari HP. Bila lupa menekan Pulang, pemilik atau admin yang memperbaikinya.</p>
      </div>
      <AbsensiPanel
        businessId={business.id}
        timezone={business.timezone}
        userId={user.id}
        admin={bisaKelola(role)}
        saya={saya}
        rekap={(rek.error ? [] : (rek.data ?? [])) as RekapAbsen[]}
        shifts={(shf.error ? [] : (shf.data ?? [])) as ShiftAbsen[]}
        pilih={pilih}
        dari={dari}
        sampai={sampai}
      />
    </>
  );
}
