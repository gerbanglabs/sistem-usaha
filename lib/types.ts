export type Role = 'owner' | 'admin' | 'kasir';
export type BizType = 'retail' | 'kuliner' | 'jasa' | 'rental' | 'produksi' | 'online';
export type PayMethod = 'tunai' | 'transfer' | 'qris' | 'tempo';
export type SaleStatus = 'selesai' | 'tempo' | 'batal';

export interface Business {
  id: string;
  name: string;
  type: BizType;
  timezone: string;
  modules: string[];
  allow_negative_stock: boolean;
  cashier_max_discount_pct: number;
  loyalty_rupiah: number;
  tax_pct: number;
  service_pct: number;
  address: string | null;
  phone: string | null;
  receipt_footer: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  business_id: string;
  name: string;
}

export interface Product {
  id: string;
  business_id: string;
  category_id: string | null;
  name: string;
  price: number;
  cost: number;
  unit: string;
  track_stock: boolean;
  stock: number;
  min_stock: number;
  barcode: string | null;
  active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
}

export interface SaleItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  subtotal: number;
}

export interface Sale {
  id: string;
  number: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  received: number | null;
  method: PayMethod;
  status: SaleStatus;
  due_date: string | null;
  note: string | null;
  cancel_reason: string | null;
  created_at: string;
}

export interface CashEntry {
  id: string;
  kind: 'masuk' | 'keluar';
  account: 'tunai' | 'bank' | 'ewallet';
  category: string;
  amount: number;
  note: string | null;
  source: string;
  created_at: string;
}

export type Periode = 'hari' | 'minggu' | 'bulan';
export const PERIODE_LABEL: Record<Periode, string> = { hari: 'Hari ini', minggu: '7 hari', bulan: '30 hari' };
export const parsePeriode = (v: string | undefined): Periode => (v === 'hari' || v === 'bulan' ? v : 'minggu');
