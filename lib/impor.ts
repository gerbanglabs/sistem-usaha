// Pembaca berkas impor produk (CSV / Excel). Murni fungsi, tanpa akses jaringan atau database.
// Hasilnya hanya "usulan" untuk pratinjau. Database memeriksa ulang semuanya saat impor sungguhan.

export const MAKS_BARIS = 2000;
export const MAKS_UKURAN = 1024 * 1024; // 1 MB
const MAKS_KOLOM = 30;

export interface BarisImpor {
  baris: number; // nomor baris di berkas (header = 1)
  name: string;
  price: number | null;
  cost: number;
  unit: string;
  stock: number | null;
  min_stock: number;
  barcode: string;
  category: string;
  galat: string | null;
}

const ALIAS: Record<string, string[]> = {
  name: ['nama', 'nama produk', 'nama barang', 'nama item', 'produk', 'barang', 'item', 'name'],
  price: ['harga', 'harga jual', 'harga satuan', 'price'],
  cost: ['modal', 'harga modal', 'harga beli', 'hpp', 'cost'],
  unit: ['satuan', 'unit'],
  stock: ['stok', 'stok awal', 'stock', 'jumlah'],
  min_stock: ['stok minimum', 'stok min', 'min stok', 'minimum stok', 'batas stok', 'min stock'],
  barcode: ['barcode', 'kode', 'kode barang', 'sku'],
  category: ['kategori', 'category', 'jenis'],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const bersih = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

/** "Rp 2.500", "2.500,50", "2,500.50", "2500" → angka. Mengembalikan null jika tidak bisa dibaca. */
export function parseAngka(raw: string): number | null {
  let s = raw.replace(/rp\.?/gi, '').replace(/\s+/g, '').trim();
  if (s === '') return null;
  if (!/^[0-9.,]+$/.test(s)) return null;
  const titik = (s.match(/\./g) ?? []).length, koma = (s.match(/,/g) ?? []).length;
  if (titik && koma) {
    const desimal = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const ribuan = desimal === ',' ? '.' : ',';
    s = s.split(ribuan).join('').replace(desimal, '.');
  } else if (koma) {
    s = koma === 1 && /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.split(',').join('');
  } else if (titik) {
    s = titik === 1 && /\.\d{1,2}$/.test(s) ? s : s.split('.').join('');
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Parser CSV (RFC 4180): kutip ganda, koma/titik-koma/tab, baris baru di dalam kutip. */
export function parseCsv(teks: string): string[][] {
  const t = teks.replace(/^﻿/, '');
  const kepala = t.split(/\r?\n/, 1)[0] ?? '';
  const pemisah = [';', '\t', ','].map((d) => [d, kepala.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const out: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === pemisah) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      out.push(row); row = [];
      if (out.length > MAKS_BARIS + 5) throw new Error(`Berkas terlalu besar. Maksimal ${MAKS_BARIS} baris produk.`);
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); out.push(row); }
  return out;
}

/** Ubah tabel mentah (baris pertama = judul kolom) menjadi baris yang sudah diperiksa. */
export function bacaTabel(tabel: string[][]): { baris: BarisImpor[]; kolomTidakDikenal: string[] } {
  const rows = tabel.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  if (rows.length === 0) throw new Error('Berkas kosong.');
  const kepala = rows[0].slice(0, MAKS_KOLOM).map((h) => norm(String(h ?? '')));
  const idx: Record<string, number> = {};
  for (const [k, al] of Object.entries(ALIAS)) {
    const i = kepala.findIndex((h) => al.includes(h));
    if (i >= 0) idx[k] = i;
  }
  if (idx.name === undefined || idx.price === undefined) {
    throw new Error('Kolom "Nama" dan "Harga jual" wajib ada di baris pertama. Pakai berkas contoh agar judul kolomnya pas.');
  }
  const dikenal = new Set(Object.values(idx));
  const kolomTidakDikenal = kepala.map((h, i) => (h && !dikenal.has(i) ? h : '')).filter(Boolean);
  if (rows.length - 1 > MAKS_BARIS) throw new Error(`Terlalu banyak baris (${rows.length - 1}). Maksimal ${MAKS_BARIS} produk per berkas.`);

  const ambil = (r: string[], k: string) => (idx[k] === undefined ? '' : bersih(String(r[idx[k]] ?? '')));
  const baris: BarisImpor[] = rows.slice(1).map((r, n) => {
    const galat: string[] = [];
    const name = ambil(r, 'name');
    if (!name) galat.push('Nama kosong');
    else if (name.length > 120) galat.push('Nama lebih dari 120 huruf');

    const hargaMentah = ambil(r, 'price');
    const price = parseAngka(hargaMentah);
    if (hargaMentah === '') galat.push('Harga jual kosong');
    else if (price === null) galat.push(`Harga jual "${hargaMentah.slice(0, 20)}" bukan angka`);
    else if (price > 1e11) galat.push('Harga jual terlalu besar');

    const modalMentah = ambil(r, 'cost');
    let cost = 0;
    if (modalMentah !== '') {
      const c = parseAngka(modalMentah);
      if (c === null || c > 1e11) galat.push(`Modal "${modalMentah.slice(0, 20)}" tidak valid`); else cost = c;
    }
    const stokMentah = ambil(r, 'stock');
    let stock: number | null = null;
    if (stokMentah !== '') {
      const s = parseAngka(stokMentah);
      if (s === null || s > 1e9) galat.push(`Stok "${stokMentah.slice(0, 20)}" tidak valid`); else stock = s;
    }
    const minMentah = ambil(r, 'min_stock');
    let min_stock = 0;
    if (minMentah !== '') {
      const m = parseAngka(minMentah);
      if (m === null || m > 1e9) galat.push(`Stok minimum "${minMentah.slice(0, 20)}" tidak valid`); else min_stock = m;
    }
    const unit = ambil(r, 'unit');
    if (unit.length > 20) galat.push('Satuan lebih dari 20 huruf');
    const barcode = ambil(r, 'barcode');
    if (barcode.length > 64) galat.push('Barcode lebih dari 64 karakter');
    const category = ambil(r, 'category');
    if (category.length > 60) galat.push('Kategori lebih dari 60 huruf');

    return { baris: n + 2, name, price, cost, unit, stock, min_stock, barcode, category, galat: galat.length ? galat.join('; ') : null };
  });

  // Barcode kembar di dalam berkas: yang pertama dipakai, sisanya ditandai
  const lihat = new Set<string>();
  for (const b of baris) {
    if (!b.barcode || b.galat) continue;
    if (lihat.has(b.barcode)) b.galat = 'Barcode kembar dengan baris di atasnya';
    else lihat.add(b.barcode);
  }
  return { baris, kolomTidakDikenal };
}

/** Periksa kerangka ZIP (xlsx) tanpa membuka isinya: tolak bom kompresi dan struktur janggal. */
export function periksaZip(buf: Uint8Array, maksTerurai = 25 * 1024 * 1024, maksBerkas = 200): void {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.length < 22 || dv.getUint32(0, true) !== 0x04034b50) throw new Error('Berkas Excel tidak valid.');
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  }
  if (e < 0) throw new Error('Berkas Excel tidak valid.');
  const jumlah = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  if (jumlah === 0xffff || p === 0xffffffff) throw new Error('Berkas Excel terlalu besar atau tidak didukung.');
  if (jumlah > maksBerkas) throw new Error('Berkas Excel tidak wajar (terlalu banyak bagian).');
  let total = 0;
  for (let n = 0; n < jumlah; n++) {
    if (p + 46 > buf.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('Berkas Excel tidak valid.');
    const ukuran = dv.getUint32(p + 24, true);
    if (ukuran === 0xffffffff) throw new Error('Berkas Excel terlalu besar atau tidak didukung.');
    total += ukuran;
    if (total > maksTerurai) throw new Error('Isi berkas Excel terlalu besar setelah dibuka.');
    p += 46 + dv.getUint16(p + 28, true) + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
}
