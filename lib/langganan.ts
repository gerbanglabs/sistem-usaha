export interface Langganan {
  status: 'coba' | 'aktif' | 'berakhir';
  tier: 'trial' | 'usaha' | 'bisnis' | null;
  sampai: string;
  sisa_hari: number;
  maks_produk: number;
  maks_anggota: number;
  produk: number;
  anggota: number;
}
export interface Paket { code: string; tier: 'usaha' | 'bisnis'; name: string; price: number; days: number; lynk_url: string | null; max_products: number; max_members: number }

export const NAMA_PAKET: Record<string, string> = { trial: 'Masa coba', usaha: 'Usaha', bisnis: 'Bisnis' };
export const waAdmin = (pesan: string) => {
  const no = (process.env.NEXT_PUBLIC_WA_ADMIN ?? '').replace(/\D/g, '');
  return no ? `https://wa.me/${no}?text=${encodeURIComponent(pesan)}` : null;
};
