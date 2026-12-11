import type { Metadata } from 'next';
import Link from 'next/link';
import PublikLayout from '@/components/PublikLayout';
import DaftarHarga, { type PaketPublik } from '@/components/DaftarHarga';
import { createClient } from '@/lib/supabase/server';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: 'Harga',
  description: `Harga langganan ${BRAND.nama}: paket Usaha dan Bisnis, bayar per bulan atau per tahun lewat QRIS, transfer, atau e-wallet. Coba gratis ${BRAND.uji} hari.`,
  alternates: { canonical: '/harga' },
};

export default async function HargaPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc('public_plans');
  return (
    <PublikLayout>
      <section className="mx-auto w-full max-w-[1040px] px-5 pt-8 md:pt-14">
        <h1 className="max-w-[18ch] text-[38px] font-extrabold leading-[1.05] tracking-tight md:text-[52px]">Harga yang bisa dihitung di atas nota.</h1>
        <p className="mb-10 mt-4 max-w-[56ch] text-[17px] leading-relaxed text-redam">
          Coba gratis {BRAND.uji} hari dengan semua fitur, tanpa kartu kredit. Setelah itu pilih paket sesuai besar usaha. Semua fitur sama; bedanya hanya batas jumlah barang dan anggota tim.
        </p>
        <DaftarHarga paket={(data ?? []) as PaketPublik[]} />
        <div className="mt-12 grid gap-6 text-[15.5px] leading-relaxed md:grid-cols-3">
          <div><h2 className="text-[17px] font-extrabold">Cara bayar</h2><p className="mt-1 text-redam">Lewat lynk.id: QRIS, transfer bank, atau e-wallet. Gunakan email akun Anda saat membayar supaya paket aktif otomatis.</p></div>
          <div><h2 className="text-[17px] font-extrabold">Tidak ada tagihan otomatis</h2><p className="mt-1 text-redam">Anda membayar per periode. Bila tidak diperpanjang, aplikasi menjadi hanya-lihat dan datanya tetap aman.</p></div>
          <div><h2 className="text-[17px] font-extrabold">Punya banyak usaha?</h2><p className="mt-1 text-redam">Masa coba berlaku untuk usaha pertama. Tiap usaha berikutnya memakai paketnya sendiri. Lihat <Link href="/bantuan" className="font-bold text-biru underline">pertanyaan umum</Link>.</p></div>
        </div>
      </section>
    </PublikLayout>
  );
}
