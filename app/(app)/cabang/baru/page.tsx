import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import CabangBaru from '@/components/CabangBaru';
import { getContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Tambah cabang' };

export default async function CabangBaruPage() {
  const { business, role, usaha } = await getContext();
  if (role !== 'owner') redirect('/lainnya');
  const dimiliki = usaha.filter((u) => u.role === 'owner').length;
  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">Tambah cabang</h1>
        <p className="pb-4 text-[14px] leading-relaxed text-redam">Setiap cabang atau gudang adalah usaha tersendiri: stok, kas, laporan, tim, dan langganannya terpisah. Anda bisa memindahkan stok antar cabang dan melihat ringkasan gabungannya. Anda punya {dimiliki} dari maksimal 5 usaha.</p>
      </div>
      <CabangBaru tipeAwal={business.type} zonaAwal={business.timezone} penuh={dimiliki >= 5} />
    </>
  );
}
