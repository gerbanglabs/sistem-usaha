// Uji unit pembantu ekspor akuntan. Jalankan: node tests/unit/akuntan.mjs
import ts from 'typescript';
import fs from 'fs';
import os from 'os';
import path from 'path';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'akuntan-'));
fs.writeFileSync(path.join(tmp, 'akuntan.mjs'), ts.transpileModule(fs.readFileSync(new URL('../../lib/akuntan.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { rentangBulan, awalHariUtc, hariBerikut, aman } = await import(path.join(tmp, 'akuntan.mjs'));
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x))); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok(eq(rentangBulan('2026-03'), { dari: '2026-03-01', sampai: '2026-03-31' }), 'Maret: 31 hari');
ok(rentangBulan('2026-02').sampai === '2026-02-28', 'Februari biasa: 28');
ok(rentangBulan('2028-02').sampai === '2028-02-29', 'Februari kabisat: 29');
ok(rentangBulan('2026-12').sampai === '2026-12-31', 'Desember: 31');
ok(rentangBulan('2026-04').sampai === '2026-04-30', 'April: 30');
for (const x of ['2026-13', '2026-00', '26-03', '2026-3', '', null, undefined, '2026-03-01', '1999-12', '2101-01', "2026-03'; drop", '2026-03\n'])
  ok(rentangBulan(x) === null, `tidak valid ditolak: ${JSON.stringify(x)}`);

ok(awalHariUtc('2026-03-01', 'Asia/Makassar') === '2026-02-28T16:00:00.000Z', 'Makassar: 00:00 setempat = 16:00 UTC hari sebelumnya');
ok(awalHariUtc('2026-03-01', 'Asia/Jakarta') === '2026-02-28T17:00:00.000Z', 'Jakarta');
ok(awalHariUtc('2026-03-01', 'Asia/Jayapura') === '2026-02-28T15:00:00.000Z', 'Jayapura');
ok(awalHariUtc('2026-03-01', 'UTC') === '2026-03-01T00:00:00.000Z', 'UTC');
ok(awalHariUtc('2026-07-04', 'America/New_York') === '2026-07-04T04:00:00.000Z', 'zona dengan jam musim (panas)');
ok(awalHariUtc('2026-01-04', 'America/New_York') === '2026-01-04T05:00:00.000Z', 'zona dengan jam musim (dingin)');
ok(awalHariUtc('2026-03-08', 'America/New_York') === '2026-03-08T05:00:00.000Z', 'hari pergantian jam musim: awal hari masih UTC-5');
ok(awalHariUtc('2026-03-09', 'America/New_York') === '2026-03-09T04:00:00.000Z', 'sehari setelah pergantian: UTC-4');

ok(hariBerikut('2026-03-31') === '2026-04-01', 'hari berikut: akhir bulan');
ok(hariBerikut('2026-12-31') === '2027-01-01', 'hari berikut: akhir tahun');
ok(hariBerikut('2028-02-28') === '2028-02-29', 'hari berikut: kabisat');

ok(aman('=1+1') === "'=1+1" && aman('+62') === "'+62" && aman('-5') === "'-5" && aman('@x') === "'@x", 'aman: teks berawalan rumus diberi apostrof');
ok(aman('Budi') === 'Budi' && aman(12) === 12 && aman(null) === '' && aman(undefined) === '', 'aman: teks biasa, angka, kosong');
console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);
