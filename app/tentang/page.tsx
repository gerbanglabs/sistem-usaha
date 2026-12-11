import type { Metadata } from 'next';
import Link from 'next/link';
import PublikLayout from '@/components/PublikLayout';
import DaftarHarga, { type PaketPublik } from '@/components/DaftarHarga';
import { createClient } from '@/lib/supabase/server';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: { absolute: `${BRAND.nama}: kasir, stok, dan uang usaha kecil dari satu HP` },
  description: 'Aplikasi kasir dan pembukuan untuk warung, toko, kedai, salon, dan laundry. Tetap bisa menjual tanpa sinyal. Coba gratis 14 hari.',
  alternates: { canonical: '/tentang' },
  openGraph: { title: `${BRAND.nama}: kasir, stok, dan uang usaha kecil`, description: 'Catat jualan, stok, utang-piutang, dan laba dari satu HP. Coba gratis 14 hari.', type: 'website', locale: 'id_ID' },
};

const FITUR: [string, string][] = [
  ['Kasir', 'Tunai, transfer, QRIS, dan tempo. Rincian nota bisa dikirim lewat WhatsApp.'],
  ['Tanpa sinyal', 'Internet putus, jualan jalan terus. Penjualan terkirim sendiri saat tersambung.'],
  ['Stok', 'Berkurang otomatis setiap ada penjualan. Barang yang menipis ditandai.'],
  ['Uang dan utang', 'Kas masuk dan keluar, piutang pelanggan, dan hutang ke pemasok.'],
  ['Laporan', 'Omzet, laba, dan perbandingan dengan periode sebelumnya. Bisa diekspor ke Excel.'],
  ['Tim', 'Pemilik, admin, dan kasir. Kasir tidak bisa melihat harga modal dan laba.'],
  ['Pindahan', 'Sudah punya daftar barang di Excel? Impor sekali, tidak perlu mengetik ulang.'],
];

const AMAN = [
  'Data setiap usaha dipisahkan di tingkat database. Usaha lain tidak bisa melihat milik Anda.',
  'Catatan penjualan dan kas tidak bisa diubah atau dihapus. Pembatalan mencatat siapa dan kapan.',
  'Kasir tidak melihat harga modal dan laba, dan potongan harganya dibatasi.',
  'Diuji dengan lebih dari 300 simulasi serangan otomatis sebelum dirilis.',
];

export default async function TentangPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc('public_plans');
  const paket = (data ?? []) as PaketPublik[];

  return (
    <PublikLayout>
      {/* Pembuka: nota sungguhan */}
      <section className="mx-auto grid w-full max-w-[1040px] items-center gap-10 px-5 pb-6 pt-6 md:grid-cols-[1.15fr_1fr] md:gap-14 md:pt-14">
        <div>
          <h1 className="text-[40px] font-extrabold leading-[1.04] tracking-tight sm:text-[52px] md:text-[58px]">Kasir, stok, dan uang usaha Anda, rapi di satu HP.</h1>
          <p className="mt-5 max-w-[46ch] text-[18px] leading-relaxed text-redam">Dibuat untuk warung, toko, kedai, salon, dan laundry. Tetap bisa menjual saat sinyal putus.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/daftar" className="flex h-14 items-center rounded-2xl bg-biru px-7 text-[17px] font-extrabold text-white">Coba gratis {BRAND.uji} hari</Link>
            <Link href="/harga" className="py-3 text-[16px] font-bold underline decoration-2 underline-offset-4">Lihat harga</Link>
          </div>
          <p className="mt-4 text-[14px] text-redam">Tanpa kartu kredit. Datanya tetap milik Anda dan bisa diekspor kapan saja.</p>
        </div>

        <figure className="mx-auto w-full max-w-[380px] md:max-w-none">
          <div className="nota relative px-6 pb-6 pt-7 font-struk text-[15px] shadow-[0_18px_40px_-22px_rgba(16,26,51,0.45)]">
            <p className="text-center text-[17px] font-bold">WARUNG BU TINI</p>
            <p className="text-center text-[13px] text-redam">Nota NB-000128, Sabtu 14.32</p>
            <div className="mt-5 space-y-2">
              <div className="leader"><span>Kopi sachet x4</span><i /><span className="num">10.000</span></div>
              <div className="leader"><span>Gula 1 kg x1</span><i /><span className="num">16.000</span></div>
              <div className="leader"><span>Mi instan x6</span><i /><span className="num">21.000</span></div>
            </div>
            <div className="mt-4 space-y-1.5 border-t-2 border-dashed border-garis pt-4">
              <div className="flex items-baseline justify-between text-[20px] font-bold"><span>Total</span><span className="num">47.000</span></div>
              <div className="flex justify-between text-redam"><span>Tunai</span><span className="num">50.000</span></div>
              <div className="flex justify-between text-redam"><span>Kembali</span><span className="num">3.000</span></div>
            </div>
            <div className="mt-3 flex h-[66px] items-center justify-end pr-1" aria-hidden="true"><span className="stamp">LUNAS</span></div>
          </div>
          <figcaption className="mt-5 text-center text-[13px] text-redam">Contoh nota. Setiap penjualan tercatat seperti ini, lengkap dengan kembalian.</figcaption>
        </figure>
      </section>

      {/* Isi aplikasi: buku kas */}
      <section className="mx-auto mt-20 w-full max-w-[1040px] px-5" aria-labelledby="h-fitur">
        <h2 id="h-fitur" className="max-w-[20ch] text-[30px] font-extrabold leading-tight tracking-tight md:text-[38px]">Semua yang dicatat di buku kas, tanpa buku.</h2>
        <dl className="mt-8">
          {FITUR.map(([k, v]) => (
            <div key={k} className="grid gap-1 border-b-2 border-dotted border-[#b9c2d4] py-4 md:grid-cols-[170px_1fr] md:gap-6 md:py-5">
              <dt className="text-[18px] font-extrabold">{k}</dt>
              <dd className="max-w-[60ch] text-[16px] leading-relaxed text-redam">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Aman */}
      <section className="mx-auto mt-20 grid w-full max-w-[1040px] gap-8 px-5 md:grid-cols-[1fr_1.2fr]" aria-labelledby="h-aman">
        <h2 id="h-aman" className="text-[30px] font-extrabold leading-tight tracking-tight md:text-[38px]">Uang dan data Anda dijaga seperti isi laci kasir.</h2>
        <ul className="space-y-5">
          {AMAN.map((a) => <li key={a} className="border-l-4 border-biru pl-4 text-[16.5px] leading-relaxed">{a}</li>)}
        </ul>
      </section>

      {/* Mulai */}
      <section className="mx-auto mt-20 w-full max-w-[1040px] px-5" aria-labelledby="h-mulai">
        <h2 id="h-mulai" className="text-[30px] font-extrabold leading-tight tracking-tight md:text-[38px]">Mulai dalam tiga langkah.</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {[
            ['Daftar', 'Cukup email. Pilih jenis usaha dan sistem menyiapkan kategori awalnya.'],
            ['Isi barang', 'Ketik satu per satu, atau impor dari Excel kalau sudah punya daftarnya.'],
            ['Mulai jual', 'Pilih barang, masukkan uang pelanggan, selesai. Kembalian dihitung otomatis.'],
          ].map(([j, d], i) => (
            <li key={j} className="flex gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-tinta font-struk text-[20px] font-bold text-white" aria-hidden="true">{i + 1}</span>
              <div><h3 className="text-[19px] font-extrabold">{j}</h3><p className="mt-1 text-[15.5px] leading-relaxed text-redam">{d}</p></div>
            </li>
          ))}
        </ol>
      </section>

      {/* Harga */}
      <section className="mx-auto mt-20 w-full max-w-[1040px] px-5" aria-labelledby="h-harga">
        <h2 id="h-harga" className="text-[30px] font-extrabold leading-tight tracking-tight md:text-[38px]">Harga jelas, bayar per bulan.</h2>
        <p className="mb-8 mt-3 max-w-[52ch] text-[16.5px] leading-relaxed text-redam">Semua fitur sama di kedua paket. Bedanya hanya batas jumlah barang dan anggota tim. Tidak ada perpanjangan otomatis.</p>
        <DaftarHarga paket={paket} />
      </section>

      {/* Penutup */}
      <section className="mx-auto mt-20 w-full max-w-[1040px] px-5">
        <div className="rounded-3xl bg-biru-tua px-7 py-10 text-white md:flex md:items-center md:justify-between md:gap-10 md:px-12">
          <div>
            <h2 className="max-w-[22ch] text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">Coba {BRAND.uji} hari. Tidak cocok, tinggal berhenti.</h2>
            <p className="mt-2 text-[16px] text-white/75">Tidak perlu kartu kredit dan tidak ada tagihan otomatis.</p>
          </div>
          <Link href="/daftar" className="mt-7 flex h-14 w-full shrink-0 items-center justify-center rounded-2xl bg-kuning px-8 text-[17px] font-extrabold text-tinta md:mt-0 md:w-auto">Mulai coba gratis</Link>
        </div>
      </section>
    </PublikLayout>
  );
}
