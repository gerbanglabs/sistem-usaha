import type { Baris } from './escpos';
import { angka, rp } from './format';

export type DataStruk = {
  usaha: { nama: string; alamat: string | null; telp: string | null; footer: string | null };
  waktu: string; nomor: string; pelanggan: string | null;
  items: { name: string; note: string | null; qty: number; price: number; subtotal: number }[];
  subtotal: number; diskon: number; promo: string | null; service: number; pajak: number; total: number; dibayar: number;
  status: string; metode: string; split: boolean; diterima: number | null; bayar: { method: string; amount: number }[]; retur: boolean;
};

/** Susunan struk untuk printer thermal. Isinya sama dengan struk di layar (tanpa logo). */
export function dokStruk(d: DataStruk): Baris[] {
  const o: Baris[] = [{ t: 'teks', s: d.usaha.nama, rata: 'tengah', tebal: true }];
  if (d.usaha.alamat) o.push({ t: 'teks', s: d.usaha.alamat, rata: 'tengah' });
  if (d.usaha.telp) o.push({ t: 'teks', s: `Telp ${d.usaha.telp}`, rata: 'tengah' });
  o.push({ t: 'garis' }, { t: 'teks', s: d.waktu }, { t: 'teks', s: `Nota ${d.nomor}${d.pelanggan ? ` - ${d.pelanggan}` : ''}` }, { t: 'garis' });
  for (const i of d.items) {
    o.push({ t: 'teks', s: i.name });
    if (i.note) o.push({ t: 'teks', s: `  * ${i.note}` });
    o.push({ t: 'kolom', kiri: `  ${angka(i.qty)} x ${angka(i.price)}`, kanan: angka(i.subtotal) });
  }
  o.push({ t: 'garis' });
  if (d.diskon > 0 || d.service > 0 || d.pajak > 0) o.push({ t: 'kolom', kiri: 'Subtotal', kanan: rp(d.subtotal) });
  if (d.diskon > 0) o.push({ t: 'kolom', kiri: d.promo ? `Diskon (${d.promo})` : 'Diskon', kanan: `- ${rp(d.diskon)}` });
  if (d.service > 0) o.push({ t: 'kolom', kiri: 'Service', kanan: rp(d.service) });
  if (d.pajak > 0) o.push({ t: 'kolom', kiri: 'Pajak', kanan: rp(d.pajak) });
  o.push({ t: 'kolom', kiri: 'TOTAL', kanan: rp(d.total), tebal: true });
  if (d.status === 'tempo') {
    o.push({ t: 'kolom', kiri: 'Dibayar di muka', kanan: rp(d.dibayar) }, { t: 'kolom', kiri: 'Sisa tagihan', kanan: rp(d.total - d.dibayar), tebal: true });
  } else if (d.split && d.bayar.length > 0) {
    for (const b of d.bayar) o.push({ t: 'kolom', kiri: b.method.toUpperCase(), kanan: rp(b.amount) });
    if (d.diterima != null && d.diterima > d.total) o.push({ t: 'kolom', kiri: 'Kembali', kanan: rp(d.diterima - d.total) });
  } else if (d.metode === 'tunai' && d.diterima != null) {
    o.push({ t: 'kolom', kiri: 'Tunai', kanan: rp(d.diterima) }, { t: 'kolom', kiri: 'Kembali', kanan: rp(d.diterima - d.total) });
  } else o.push({ t: 'kolom', kiri: 'Dibayar via', kanan: d.metode.toUpperCase() });
  if (d.retur && d.status !== 'batal') o.push({ t: 'teks', s: 'Nota sudah disesuaikan setelah retur.', rata: 'tengah' });
  if (d.status === 'batal') o.push({ t: 'kosong' }, { t: 'teks', s: 'DIBATALKAN', rata: 'tengah', tebal: true });
  o.push({ t: 'kosong' }, { t: 'teks', s: d.usaha.footer || 'Simpan struk ini sebagai bukti.', rata: 'tengah' });
  return o;
}

/** Tiket dapur: tulisan besar agar terbaca dari jauh. */
export function dokTiket(label: string, waktu: string, ulang: boolean, baris: { nama: string; qty: number; note: string; kat: string }[]): Baris[] {
  const o: Baris[] = [{ t: 'teks', s: label, rata: 'tengah', tebal: true, besar: true }, { t: 'teks', s: `${waktu}${ulang ? ' - CETAK ULANG' : ''}`, rata: 'tengah' }, { t: 'garis' }];
  const kat = [...new Set(baris.map((b) => b.kat))];
  for (const k of kat) {
    if (kat.length > 1) o.push({ t: 'teks', s: `[ ${k} ]`, tebal: true });
    for (const b of baris.filter((x) => x.kat === k)) {
      o.push({ t: 'teks', s: `${angka(b.qty)} x ${b.nama}`, tebal: true, besar: true });
      if (b.note) o.push({ t: 'teks', s: `  * ${b.note}`, tebal: true });
    }
    o.push({ t: 'kosong' });
  }
  return o;
}
