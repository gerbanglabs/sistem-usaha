import type { Metadata } from 'next';
import Link from 'next/link';
import HalamanHukum from '@/components/HalamanHukum';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = { title: 'Syarat penggunaan', description: `Syarat penggunaan layanan ${BRAND.nama}.`, alternates: { canonical: '/syarat' } };

export default function SyaratPage() {
  const kami = BRAND.penyelenggara || BRAND.nama;
  const kontak = BRAND.email ? <a href={`mailto:${BRAND.email}`} className="font-bold text-biru underline">{BRAND.email}</a> : 'kontak yang tertera di bagian bawah halaman';
  return (
    <HalamanHukum
      judul="Syarat penggunaan"
      diperbarui="30 November 2026"
      pembuka={<p>Dengan membuat akun atau memakai {BRAND.nama} ("layanan"), Anda setuju dengan syarat berikut. Layanan ini disediakan oleh {kami} ("kami"). Jika tidak setuju, mohon jangan memakai layanan.</p>}
      bagian={[
        { judul: 'Tentang layanan', isi: <p>{BRAND.nama} adalah aplikasi web untuk mencatat penjualan, stok, keuangan, dan laporan usaha. Layanan berjalan di browser dan dapat dipasang di layar utama HP.</p> },
        { judul: 'Akun Anda', isi: (<><p>Anda bertanggung jawab atas kerahasiaan kata sandi dan atas semua kegiatan di akun Anda, termasuk yang dilakukan anggota tim yang Anda undang. Gunakan kata sandi yang kuat dan jangan membagikannya.</p><p>Anda menyatakan data yang Anda berikan benar, dan Anda berhak memakai data pelanggan, pemasok, dan barang yang Anda masukkan.</p></>) },
        { judul: 'Masa coba dan langganan', isi: (<>
          <ul>
            <li>Usaha pertama pada setiap akun mendapat masa coba gratis {BRAND.uji} hari dengan batas paket Bisnis. Usaha berikutnya tidak mendapat masa coba dan memerlukan paket berbayar.</li>
            <li>Setelah masa coba, penggunaan penuh memerlukan paket berbayar (Usaha atau Bisnis). Batas jumlah barang dan anggota tim mengikuti paket yang tertera di halaman <Link href="/harga" className="font-bold text-biru underline">Harga</Link>.</li>
            <li>Pembayaran dilakukan per periode (bulanan atau tahunan) melalui lynk.id. Tidak ada perpanjangan atau penagihan otomatis. Memperpanjang sebelum masa habis menambah waktu dari sisa yang ada.</li>
            <li>Kami dapat mengubah harga dan batas paket. Perubahan berlaku untuk pembayaran berikutnya, tidak untuk periode yang sudah dibayar.</li>
          </ul>
        </>) },
        { judul: 'Bila langganan berakhir', isi: <p>Saat masa coba atau langganan berakhir, usaha Anda menjadi hanya-lihat: riwayat dapat dibuka dan diekspor, tetapi pencatatan baru (penjualan, stok, kas, pembelian, barang, pelanggan, undangan) dinonaktifkan sampai Anda memperpanjang. Data Anda tidak dihapus karena langganan berakhir.</p> },
        { judul: 'Pengembalian dana', isi: (<><p>Pembayaran langganan pada dasarnya tidak dapat dikembalikan karena layanan langsung aktif. Pengecualian: pembayaran ganda, kesalahan penagihan dari pihak kami, atau gangguan layanan berkepanjangan yang menghalangi pemakaian. Ajukan dalam 7 hari sejak pembayaran melalui {kontak}, sertakan email akun dan bukti pembayaran.</p></>) },
        { judul: 'Yang tidak boleh dilakukan', isi: (<ul>
          <li>Memakai layanan untuk kegiatan yang melanggar hukum, penipuan, atau mencatat transaksi fiktif untuk menipu pihak lain.</li>
          <li>Mencoba membobol, mengganggu, atau mengakses data usaha lain, termasuk pengujian keamanan tanpa izin tertulis dari kami.</li>
          <li>Menyalahgunakan masa coba, misalnya membuat banyak akun demi menghindari pembayaran.</li>
          <li>Menjual kembali atau menyewakan akses layanan tanpa persetujuan kami.</li>
        </ul>) },
        { judul: 'Data Anda', isi: <p>Data usaha yang Anda masukkan tetap milik Anda. Kami memprosesnya hanya untuk menjalankan layanan, sebagaimana dijelaskan di <Link href="/privasi" className="font-bold text-biru underline">Kebijakan privasi</Link>. Anda dapat mengekspor data ke Excel kapan saja, termasuk setelah langganan berakhir. Catatan penjualan dan kas bersifat tidak dapat diubah atau dihapus demi keutuhan pembukuan; koreksi dilakukan lewat pembatalan atau pencatatan baru.</p> },
        { judul: 'Ketersediaan dan batas tanggung jawab', isi: (<><p>Kami berusaha menjaga layanan tetap berjalan, tetapi tidak menjamin layanan bebas gangguan atau galat. Mode tanpa sinyal menyimpan penjualan di perangkat Anda sampai terkirim; harga dan stok akhir tetap ditentukan server, sehingga penjualan yang dicatat tanpa sinyal dapat ditandai untuk diperiksa. Mohon menjaga perangkat tetap terkunci dan tidak menghapus data situs sebelum penjualan terkirim.</p><p>Layanan bukan pengganti akuntan atau konsultan pajak. Sejauh diizinkan hukum, tanggung jawab kami atas kerugian yang timbul dari pemakaian layanan dibatasi sebesar total biaya langganan yang Anda bayarkan dalam 3 bulan terakhir.</p></>) },
        { judul: 'Penghentian', isi: <p>Anda dapat berhenti kapan saja dengan tidak memperpanjang atau menghapus usaha Anda dari menu pengaturan. Kami dapat menangguhkan akun yang melanggar syarat ini, dengan pemberitahuan bila memungkinkan.</p> },
        { judul: 'Perubahan dan hukum yang berlaku', isi: <p>Kami dapat memperbarui syarat ini; perubahan penting diumumkan di dalam aplikasi atau lewat email. Memakai layanan setelah perubahan berarti Anda menerimanya. Syarat ini tunduk pada hukum Republik Indonesia. Pertanyaan: {kontak}.</p> },
      ]}
    />
  );
}
