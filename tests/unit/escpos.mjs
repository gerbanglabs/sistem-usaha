// Uji unit encoder ESC/POS dan susunan struk. Tanpa printer, tanpa browser.
// Jalankan: node tests/unit/escpos.mjs
import ts from 'typescript';
import fs from 'fs';
import os from 'os';
import path from 'path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'escpos-'));
for (const f of ['escpos', 'format', 'dokstruk']) {
  let src = fs.readFileSync(new URL(`../../lib/${f}.ts`, import.meta.url), 'utf8');
  let js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  js = js.replace(/from '\.\/(escpos|format)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(tmp, f + '.mjs'), js);
}
const { encode, bersihkan, bungkus, keBase64 } = await import(path.join(tmp, 'escpos.mjs'));
const { dokStruk, dokTiket } = await import(path.join(tmp, 'dokstruk.mjs'));

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x))); };
const teks = (u) => Buffer.from(u).toString('latin1');
// membaca byte seperti printer: buang perintah, sisakan teks per baris
function lihat(u) {
  const out = []; let cur = '';
  for (let i = 0; i < u.length; i++) {
    const c = u[i];
    if (c === 0x1b) { i += u[i + 1] === 0x40 ? 1 : 2; continue; }
    if (c === 0x1d) { i += u[i + 1] === 0x56 ? 3 : 2; continue; }
    if (c === 0x0a) { out.push(cur); cur = ''; continue; }
    cur += String.fromCharCode(c);
  }
  return out;
}
const garis = lihat;

// pembersihan karakter
ok(bersihkan('Kopi Susu × 2 · Es’') === "Kopi Susu x 2 - Es'", 'simbol umum diganti ke ASCII', bersihkan('Kopi Susu × 2 · Es’'));
ok(bersihkan('Café Ñandú') === 'Cafe Nandu', 'aksen dibuang');
ok(bersihkan('日本') === '??', 'huruf non-Latin jadi tanda tanya, tidak merusak printer');
ok(bersihkan('a\x1b@b\x1d\x56c\x00') === 'a@bVc', 'karakter kendali dibuang: teks pelanggan tidak bisa menyuntik perintah printer');
ok(bersihkan('a\nb\tc') === 'a b c', 'baris baru dan tab jadi spasi');
ok(bersihkan('😀 ok') === '? ok' || bersihkan('😀 ok') === '?? ok', 'emoji aman');

// bungkus
ok(bungkus('satu dua tiga empat', 10).join('|') === 'satu dua|tiga empat', 'kata dibungkus di spasi');
ok(bungkus('x'.repeat(25), 10).join('|') === 'xxxxxxxxxx|xxxxxxxxxx|xxxxx', 'kata terlalu panjang dipotong paksa');
ok(bungkus('', 10).length === 1 && bungkus('   ', 10)[0] === '', 'teks kosong aman');
ok(bungkus('a'.repeat(31) + ' b', 32).every((l) => l.length <= 32), 'tidak ada baris melebihi lebar');

// perintah dasar
const u = encode([{ t: 'teks', s: 'Halo', rata: 'tengah', tebal: true }], 32, { potong: false });
ok(u[0] === 0x1b && u[1] === 0x40, 'diawali ESC @ (reset printer)');
const hex = Buffer.from(u).toString('hex');
ok(hex.includes('1b6101') && hex.includes('1b4501') && hex.includes('48616c6f0a'), 'rata tengah, tebal, teks, dan baris baru');
ok(hex.includes('1b4500') && hex.endsWith('1b6403'), 'tebal dimatikan sesudahnya dan kertas diumpan 3 baris');
ok(!Buffer.from(encode([{ t: 'teks', s: 'x' }], 32)).toString('hex').includes('1d5642'), 'tanpa pemotong: tidak mengirim perintah potong');
ok(Buffer.from(encode([{ t: 'teks', s: 'x' }], 32, { potong: true })).toString('hex').endsWith('1d564200'), 'dengan pemotong: perintah potong di akhir');
ok(Buffer.from(encode([{ t: 'teks', s: 'x' }], 32, { umpan: 99 })).toString('hex').endsWith('1b640a'), 'umpan dibatasi 10');
ok(Buffer.from(encode([{ t: 'teks', s: 'BESAR', besar: true }], 32)).toString('hex').includes('1d2111'), 'ukuran dobel memakai GS !');
const dobel = garis(encode([{ t: 'teks', s: 'a'.repeat(20), besar: true }], 32)).filter((l) => l.includes('a'));
ok(dobel.length === 2 && dobel.every((l) => l.length <= 16), 'ukuran dobel membungkus di setengah lebar');

// kolom
for (const w of [32, 48]) {
  const k = garis(encode([{ t: 'kolom', kiri: 'TOTAL', kanan: 'Rp 18.500' }], w));
  const l = k.find((x) => x.includes('TOTAL'));
  ok(l.length === w && l.startsWith('TOTAL') && l.endsWith('Rp 18.500'), `kolom ${w}: kanan rata kanan, panjang pas`, l);
}
{
  const k = garis(encode([{ t: 'kolom', kiri: 'Nasi goreng spesial seafood dengan telur mata sapi', kanan: 'Rp 45.000' }], 32));
  const isi = k.filter((x) => x.length > 0);
  ok(isi.every((x) => x.length <= 32) && isi.some((x) => x.endsWith('Rp 45.000')), 'kolom: nama panjang dibungkus, harga tetap di kanan', isi);
}
{
  const k = garis(encode([{ t: 'kolom', kiri: 'A', kanan: 'Rp ' + '9'.repeat(40) }], 32));
  ok(k.every((x) => x.length <= 32) && k.some((x) => x.trim() === 'A'), 'kolom: nilai kanan terlalu panjang tidak melebihi lebar, nama tetap tercetak', k);
}
ok(garis(encode([{ t: 'garis' }], 32)).some((l) => l === '-'.repeat(32)), 'garis putus selebar kertas 58 mm');

// struk lengkap
const base = {
  usaha: { nama: 'Toko Berkah', alamat: 'Jl. Pelabuhan 5, Makassar', telp: '0411123456', footer: 'Terima kasih' }, waktu: '9 Des 2026, 10.15', nomor: 'NB-000007', pelanggan: 'Bu Ani',
  items: [{ name: 'Kopi sachet', note: 'tanpa gula', qty: 2, price: 2500, subtotal: 5000 }, { name: 'Gula 1 kg', note: null, qty: 1, price: 16000, subtotal: 16000 }],
  subtotal: 21000, diskon: 1000, promo: 'Hemat', service: 0, pajak: 0, total: 20000, dibayar: 20000, status: 'selesai', metode: 'tunai', split: false, diterima: 50000, bayar: [], retur: false,
};
const S1 = teks(encode(dokStruk(base), 32, { potong: true }));
const plain = S1.replace(/[\x00-\x09\x0b-\x1f]/g, '');
ok(garis(encode(dokStruk(base), 32)).every((l) => l.length <= 32), 'struk 58 mm: tidak ada baris lebih dari 32 karakter');
ok(/Toko Berkah/.test(plain) && /NB-000007/.test(plain) && /Bu Ani/.test(plain) && /tanpa gula/.test(plain) && /Kopi sachet/.test(plain), 'struk memuat nama usaha, nomor, pelanggan, barang, catatan');
ok(/TOTAL\s+Rp\s?20\.000/.test(plain) && /Diskon \(Hemat\)\s+- Rp\s?1\.000/.test(plain) && /Kembali\s+Rp\s?30\.000/.test(plain), 'struk: total, diskon bernama, kembalian 30.000');
ok(!/[^\x00-\x7f]/.test(S1), 'seluruh keluaran 100% ASCII/byte perintah (tidak ada karakter di luar 0-127)');
const tempo = teks(encode(dokStruk({ ...base, status: 'tempo', dibayar: 5000 }), 32)).replace(/[\x00-\x09\x0b-\x1f]/g, '');
ok(/Sisa tagihan\s+Rp\s?15\.000/.test(tempo) && !/Kembali/.test(tempo), 'struk tempo: sisa tagihan, tanpa kembalian');
const batal = teks(encode(dokStruk({ ...base, status: 'batal' }), 32));
ok(/DIBATALKAN/.test(batal), 'struk batal bertanda DIBATALKAN');
const split = teks(encode(dokStruk({ ...base, split: true, bayar: [{ method: 'tunai', amount: 10000 }, { method: 'qris', amount: 10000 }], diterima: 20000 }), 32)).replace(/[\x00-\x09\x0b-\x1f]/g, '');
ok(/TUNAI\s+Rp\s?10\.000/.test(split) && /QRIS\s+Rp\s?10\.000/.test(split), 'struk bayar campur: tiap metode tampil');
const jahat = teks(encode(dokStruk({ ...base, usaha: { ...base.usaha, nama: 'Toko\x1b@\x1d\x56\x00' }, items: [{ name: '\x1b\x61\x02Barang\x1d\x56\x41', note: null, qty: 1, price: 1, subtotal: 1 }] }), 32));
ok(!jahat.includes('\x1d\x56') && jahat.split('\x1b\x61\x02').length === 1, 'nama usaha/barang berisi perintah printer tidak lolos');
const ok48 = garis(encode(dokStruk(base), 48)).every((l) => l.length <= 48) && garis(encode(dokStruk(base), 48)).some((l) => l.length === 48);
ok(ok48, 'kertas 80 mm memakai 48 kolom');

// tiket dapur
const T = teks(encode(dokTiket('Meja 5', '10.20', true, [{ nama: 'Latte', qty: 2, note: 'less sugar', kat: 'Minuman' }, { nama: 'Roti', qty: 1, note: '', kat: 'Makanan' }]), 32, { potong: false }));
ok(/Meja 5/.test(T) && /CETAK ULANG/.test(T) && /less sugar/.test(T) && /\[ Minuman \]/.test(T) && /2 x Latte/.test(T) && T.includes('\x1d\x21\x11'), 'tiket dapur: label, ulang, catatan, kategori, tulisan besar');

// base64 untuk RawBT
ok(Buffer.from(keBase64(Uint8Array.from([0x1b, 0x40, 0x41])), 'base64').toString('hex') === '1b4041', 'base64 RawBT bisa dikembalikan persis');
const besar = new Uint8Array(100000).map((_, i) => i % 256);
ok(Buffer.from(keBase64(besar), 'base64').equals(Buffer.from(besar)), 'base64 data besar (100 KB) utuh');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);
