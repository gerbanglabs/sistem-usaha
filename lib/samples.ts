import type { BizType } from './types';

export interface SampleItem {
  name: string;
  price: number;
  cost: number;
  category: string;
  stock?: number; // hanya untuk usaha yang memakai stok
  min?: number;
}

// Contoh isi katalog saat pengaturan awal (opsional, bisa dihapus/diubah kapan saja)
export const SAMPLES: Partial<Record<BizType, SampleItem[]>> = {
  retail: [
    { name: 'Kopi sachet', price: 2500, cost: 1800, category: 'Minuman', stock: 120, min: 20 },
    { name: 'Teh celup', price: 7500, cost: 5500, category: 'Minuman', stock: 35, min: 10 },
    { name: 'Air mineral 600ml', price: 4000, cost: 2800, category: 'Minuman', stock: 60, min: 12 },
    { name: 'Mi instan', price: 3500, cost: 2800, category: 'Makanan', stock: 80, min: 20 },
    { name: 'Biskuit kelapa', price: 9000, cost: 7000, category: 'Makanan', stock: 22, min: 10 },
    { name: 'Gula 1 kg', price: 16000, cost: 14000, category: 'Sembako', stock: 15, min: 5 },
    { name: 'Minyak 1 L', price: 18000, cost: 16000, category: 'Sembako', stock: 12, min: 5 },
    { name: 'Beras 5 kg', price: 68000, cost: 62000, category: 'Sembako', stock: 14, min: 4 },
  ],
  kuliner: [
    { name: 'Nasi goreng spesial', price: 22000, cost: 11000, category: 'Makanan' },
    { name: 'Mie ayam bakso', price: 18000, cost: 8500, category: 'Makanan' },
    { name: 'Ayam geprek', price: 20000, cost: 10000, category: 'Makanan' },
    { name: 'Es teh manis', price: 5000, cost: 1200, category: 'Minuman' },
    { name: 'Kopi susu', price: 12000, cost: 4500, category: 'Minuman' },
    { name: 'Pisang goreng', price: 8000, cost: 3000, category: 'Camilan' },
  ],
  jasa: [
    { name: 'Potong rambut', price: 35000, cost: 0, category: 'Rambut' },
    { name: 'Cukur jenggot', price: 15000, cost: 0, category: 'Rambut' },
    { name: 'Creambath', price: 75000, cost: 15000, category: 'Perawatan' },
    { name: 'Pijat kepala', price: 40000, cost: 0, category: 'Perawatan' },
    { name: 'Hair coloring', price: 180000, cost: 60000, category: 'Warna' },
  ],
};
