import type { BizType } from './types';
import type { IconName } from '@/components/Icon';

export interface BizInfo {
  label: string;
  item: string;
  itemL: string;
  tracksStock: boolean;
  navLabel: string;
  unit: string;
  icon: IconName;
  supported: boolean;
}

// Istilah menyesuaikan jenis usaha. "supported" = tampilan khusus sudah ada di MVP.
export const BIZ: Record<BizType, BizInfo> = {
  retail: { label: 'Toko', item: 'Produk', itemL: 'produk', tracksStock: true, navLabel: 'Stok', unit: 'pcs', icon: 'store', supported: true },
  kuliner: { label: 'Kuliner', item: 'Menu', itemL: 'menu', tracksStock: false, navLabel: 'Menu', unit: 'porsi', icon: 'fork', supported: true },
  jasa: { label: 'Jasa', item: 'Layanan', itemL: 'layanan', tracksStock: false, navLabel: 'Layanan', unit: 'kali', icon: 'scissors', supported: true },
  rental: { label: 'Rental', item: 'Barang sewa', itemL: 'barang sewa', tracksStock: false, navLabel: 'Barang', unit: 'unit', icon: 'key', supported: false },
  produksi: { label: 'Produksi', item: 'Produk', itemL: 'produk', tracksStock: true, navLabel: 'Stok', unit: 'pcs', icon: 'factory', supported: false },
  online: { label: 'Online', item: 'Produk', itemL: 'produk', tracksStock: true, navLabel: 'Stok', unit: 'pcs', icon: 'globe', supported: false },
};

export const BIZ_ORDER: BizType[] = ['retail', 'kuliner', 'jasa', 'rental', 'produksi', 'online'];

export const TIMEZONES: [string, string][] = [
  ['Asia/Jakarta', 'WIB (Jakarta)'],
  ['Asia/Makassar', 'WITA (Makassar)'],
  ['Asia/Jayapura', 'WIT (Jayapura)'],
];

export const METODE: [string, string][] = [
  ['tunai', 'Tunai'],
  ['transfer', 'Transfer'],
  ['qris', 'QRIS'],
  ['tempo', 'Tempo'],
];

export const AKUN_LABEL: Record<string, string> = { tunai: 'Kas tunai', bank: 'Rekening bank', ewallet: 'E-wallet' };

export const KATEGORI_MASUK = ['Penjualan lain', 'Setoran modal', 'Pinjaman', 'Lainnya'];
export const KATEGORI_KELUAR = ['Sewa tempat', 'Listrik dan air', 'Gaji', 'Transportasi', 'Belanja bahan', 'Prive', 'Lainnya'];

// Warna ubin per kategori (latar, huruf)
export const TINT: [string, string][] = [
  ['#E3EAFB', '#1F46C8'],
  ['#FFF4C7', '#8A6400'],
  ['#DDF3E8', '#14693F'],
  ['#FCE8E5', '#A42A1E'],
  ['#EDE7F9', '#5B3FA8'],
];
