import type { Metadata } from 'next';
import Link from 'next/link';
import PublikLayout from '@/components/PublikLayout';
import { BRAND, waKontak } from '@/lib/brand';

export const metadata: Metadata = {
  title: 'Pertanyaan umum',
  description: `Jawaban singkat tentang ${BRAND.nama}: internet, keamanan data, cara bayar, dan apa yang terjadi bila langganan habis.`,
  alternates: { canonical: '/bantuan' },
};

const TANYA: [string, string][] = [
  ['Apakah perlu internet?', 'Untuk menjual tidak wajib. Saat sinyal putus, penjualan disimpan di HP dan terkirim sendiri ketika tersambung. Untuk melihat laporan, menambah barang, dan mencatat kas, internet tetap dibutuhkan.'],
  ['Bisa dipakai di komputer?', 'Bisa. Aplikasi berjalan di browser HP maupun komputer. Di HP, pilih "Tambahkan ke layar utama" supaya tampil seperti aplikasi biasa.'],
  ['Bagaimana cara membayar?', 'Lewat lynk.id: QRIS, transfer bank, atau e-wallet. Saat membayar, pakai email yang sama dengan akun Anda. Paket aktif otomatis beberapa menit setelah pembayaran diterima.'],
  ['Apakah ada tagihan otomatis?', 'Tidak. Anda membayar per periode dan memperpanjang sendiri. Tidak memperpanjang berarti berhenti, tanpa biaya tersembunyi.'],
  ['Apa yang terjadi bila langganan habis?', 'Data tetap tersimpan. Anda masih bisa melihat riwayat dan mengekspor ke Excel, tetapi belum bisa mencatat penjualan, stok, atau kas sampai diperpanjang.'],
  ['Apakah data saya aman?', 'Data setiap usaha dipisahkan di database, catatan penjualan dan kas tidak bisa diubah atau dihapus, dan kasir tidak bisa melihat modal dan laba. Rinciannya ada di Kebijakan privasi.'],
  ['Data itu milik siapa?', 'Milik Anda. Anda bisa mengekspornya ke Excel kapan saja, termasuk setelah langganan habis.'],
  ['Bisa punya lebih dari satu usaha?', 'Bisa, sampai lima usaha per akun. Masa coba gratis berlaku untuk usaha pertama; tiap usaha berikutnya memakai langganannya sendiri.'],
  ['Bisa dipakai beramai-ramai?', 'Bisa. Undang admin dan kasir lewat kode undangan sekali pakai. Jumlah anggota mengikuti paket: tiga untuk Usaha, sepuluh untuk Bisnis.'],
  ['Bisa pindah dari Excel atau buku?', 'Bisa. Unduh berkas contoh, isi daftar barang Anda, lalu impor. Sampai 2.000 barang sekali impor.'],
];

export default function BantuanPage() {
  const wa = waKontak('Halo, saya punya pertanyaan tentang aplikasinya.');
  return (
    <PublikLayout>
      <section className="mx-auto w-full max-w-[760px] px-5 pt-8 md:pt-14">
        <h1 className="text-[38px] font-extrabold leading-[1.05] tracking-tight md:text-[48px]">Pertanyaan yang sering muncul.</h1>
        <div className="mt-10 divide-y-2 divide-dotted divide-[#b9c2d4] border-y-2 border-dotted border-[#b9c2d4]">
          {TANYA.map(([q, a]) => (
            <details key={q} className="group py-1">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[17.5px] font-extrabold [&::-webkit-details-marker]:hidden">
                {q}
                <svg className="shrink-0 transition-transform group-open:rotate-45" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke="#1f46c8" strokeWidth="2.4" strokeLinecap="round" /></svg>
              </summary>
              <p className="max-w-[62ch] pb-4 text-[16px] leading-relaxed text-redam">{a}</p>
            </details>
          ))}
        </div>
        <p className="mt-10 text-[16px] leading-relaxed">
          Belum terjawab? {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="font-bold text-biru underline">Tanya lewat WhatsApp</a> : BRAND.email ? <a href={`mailto:${BRAND.email}`} className="font-bold text-biru underline">{BRAND.email}</a> : 'Hubungi kami lewat kontak di bagian bawah halaman.'}
          {' '}Atau langsung <Link href="/daftar" className="font-bold text-biru underline">coba gratis {BRAND.uji} hari</Link>.
        </p>
      </section>
    </PublikLayout>
  );
}
