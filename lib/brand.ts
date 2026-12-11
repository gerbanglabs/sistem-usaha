// Identitas aplikasi di halaman publik. Ubah lewat variabel lingkungan, tanpa mengutak-atik kode.
export const BRAND = {
  nama: process.env.NEXT_PUBLIC_NAMA_APLIKASI || 'Sistem Usaha',
  penyelenggara: process.env.NEXT_PUBLIC_NAMA_PENYELENGGARA || '',
  email: process.env.NEXT_PUBLIC_EMAIL_KONTAK || '',
  situs: (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  uji: 14,
};
export const waKontak = (pesan: string) => {
  const no = (process.env.NEXT_PUBLIC_WA_ADMIN ?? '').replace(/\D/g, '');
  return no ? `https://wa.me/${no}?text=${encodeURIComponent(pesan)}` : null;
};
