import type { Metadata } from 'next';
import Link from 'next/link';
import HalamanHukum from '@/components/HalamanHukum';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = { title: 'Kebijakan privasi', description: `Data apa yang dikumpulkan ${BRAND.nama}, untuk apa, dan hak Anda atas data tersebut.`, alternates: { canonical: '/privasi' } };

export default function PrivasiPage() {
  const kami = BRAND.penyelenggara || BRAND.nama;
  const kontak = BRAND.email ? <a href={`mailto:${BRAND.email}`} className="font-bold text-biru underline">{BRAND.email}</a> : 'kontak yang tertera di bagian bawah halaman';
  return (
    <HalamanHukum
      judul="Kebijakan privasi"
      diperbarui="30 November 2026"
      pembuka={<p>Halaman ini menjelaskan data apa yang kami kumpulkan lewat {BRAND.nama}, untuk apa, dengan siapa dibagikan, dan apa hak Anda. Pengendali data pribadi adalah {kami}. Kami berpegang pada Undang-Undang Pelindungan Data Pribadi (UU No. 27 Tahun 2022).</p>}
      bagian={[
        { judul: 'Data yang kami proses', isi: (<ul>
          <li><b>Akun:</b> alamat email dan kata sandi (disimpan dalam bentuk acak satu arah, kami tidak dapat membacanya).</li>
          <li><b>Data usaha yang Anda masukkan:</b> nama usaha, barang, harga, stok, penjualan, kas, pelanggan, pemasok, dan anggota tim. Data pelanggan Anda (nama, nomor telepon) hanya kami simpan atas perintah Anda, dan Andalah yang bertanggung jawab atas dasar pemakaiannya.</li>
          <li><b>Pembayaran langganan:</b> email dan nominal yang diterima dari lynk.id untuk mengaktifkan paket. Kami tidak menyimpan nomor kartu atau rekening Anda.</li>
          <li><b>Teknis:</b> cookie sesi untuk menjaga Anda tetap masuk, dan penyimpanan di perangkat (IndexedDB dan cache) untuk mode tanpa sinyal.</li>
        </ul>) },
        { judul: 'Untuk apa data dipakai', isi: (<ul>
          <li>Menjalankan layanan: masuk, mencatat, menghitung laporan, mengirim kode undangan dan tautan pemulihan kata sandi.</li>
          <li>Menagih dan mengaktifkan langganan, serta mencegah penyalahgunaan masa coba.</li>
          <li>Menjaga keamanan, termasuk jejak aktivitas yang dapat dilihat pemilik dan admin usaha.</li>
        </ul>) },
        { judul: 'Kami tidak menjual data Anda', isi: <p>Data usaha Anda tidak dijual, tidak dipakai untuk iklan, dan tidak dibagikan ke usaha lain. Data setiap usaha dipisahkan di tingkat database. Pengelola platform hanya melihat ringkasan langganan (nama usaha, email pemilik, paket, jumlah anggota dan barang), bukan isi penjualan atau keuangan Anda.</p> },
        { judul: 'Pihak yang membantu kami', isi: (<ul>
          <li><b>Supabase</b>, penyedia basis data dan autentikasi tempat data Anda disimpan.</li>
          <li><b>lynk.id</b>, penyedia pembayaran langganan.</li>
          <li><b>Google Fonts</b>, penyedia huruf yang dimuat browser Anda, sehingga alamat IP Anda terlihat oleh Google.</li>
          <li>Penyedia hosting aplikasi ini.</li>
        </ul>) },
        { judul: 'Lama penyimpanan', isi: <p>Data disimpan selama akun dan usaha Anda ada. Langganan berakhir tidak menghapus data. Bila Anda menghapus usaha dari menu Lainnya, seluruh data usaha itu dihapus permanen dan tidak dapat dipulihkan. Catatan pembayaran langganan dapat kami simpan lebih lama sebatas yang diperlukan untuk pembukuan dan ketentuan hukum.</p> },
        { judul: 'Keamanan', isi: (<ul>
          <li>Koneksi terenkripsi (HTTPS), kata sandi minimal 10 karakter, dan batas percobaan untuk kode undangan.</li>
          <li>Hak akses per peran (pemilik, admin, kasir) ditegakkan di database. Kasir tidak dapat melihat harga modal dan laba.</li>
          <li>Catatan penjualan dan kas tidak dapat diubah atau dihapus.</li>
          <li>Pengujian keamanan otomatis dijalankan sebelum rilis. Tidak ada sistem yang kebal; bila terjadi kebocoran data yang berdampak pada Anda, kami akan memberi tahu Anda dan pihak berwenang sesuai ketentuan.</li>
        </ul>) },
        { judul: 'Hak Anda', isi: (<><p>Anda berhak mengakses, memperbaiki, mengekspor, dan menghapus data Anda, serta menarik persetujuan. Ekspor ke Excel dan penghapusan usaha dapat dilakukan sendiri dari menu Lainnya. Untuk permintaan lain, termasuk penghapusan akun, hubungi {kontak}; kami menjawab dalam 14 hari.</p></>) },
        { judul: 'Anak di bawah umur', isi: <p>Layanan ditujukan bagi pelaku usaha dewasa. Kami tidak dengan sengaja mengumpulkan data anak di bawah 18 tahun.</p> },
        { judul: 'Perubahan', isi: <p>Perubahan kebijakan ini diumumkan di halaman ini dengan tanggal pembaruan baru, dan lewat email bila perubahannya penting. Lihat juga <Link href="/syarat" className="font-bold text-biru underline">Syarat penggunaan</Link>.</p> },
      ]}
    />
  );
}
