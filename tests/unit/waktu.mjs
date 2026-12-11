// Uji unit pembantu tanggal dan zona waktu. Jalankan: node tests/unit/waktu.mjs
import ts from 'typescript';
import fs from 'fs';
import os from 'os';
import path from 'path';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'waktu-'));
fs.writeFileSync(path.join(tmp, 'waktu.mjs'), ts.transpileModule(fs.readFileSync(new URL('../../lib/waktu.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { hariIniDi, tambahHari, rentang, keIso, dariIso, durasi } = await import(path.join(tmp, 'waktu.mjs'));
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x))); };

ok(keIso('2026-12-10', '08:30', 'Asia/Makassar') === '2026-12-10T00:30:00.000Z', 'Makassar (UTC+8): 08:30 → 00:30 UTC', keIso('2026-12-10', '08:30', 'Asia/Makassar'));
ok(keIso('2026-12-10', '00:15', 'Asia/Makassar') === '2026-12-09T16:15:00.000Z', 'lewat tengah malam: 00:15 setempat → hari sebelumnya di UTC');
ok(keIso('2026-12-10', '23:59', 'Asia/Jakarta') === '2026-12-10T16:59:00.000Z', 'Jakarta (UTC+7)');
ok(keIso('2026-12-10', '08:00', 'Asia/Jayapura') === '2026-12-09T23:00:00.000Z', 'Jayapura (UTC+9)');
ok(keIso('2026-07-04', '09:00', 'America/New_York') === '2026-07-04T13:00:00.000Z', 'zona dengan jam musim (musim panas, UTC-4)');
ok(keIso('2026-01-04', '09:00', 'America/New_York') === '2026-01-04T14:00:00.000Z', 'zona dengan jam musim (musim dingin, UTC-5)');
for (const tz of ['Asia/Makassar', 'Asia/Jakarta', 'America/New_York']) {
  const r = dariIso(keIso('2026-03-15', '17:45', tz), tz);
  ok(r.tgl === '2026-03-15' && r.jam === '17:45', `bolak-balik utuh di ${tz}`, r);
}
ok(JSON.stringify(dariIso('2026-12-09T16:15:00.000Z', 'Asia/Makassar')) === '{"tgl":"2026-12-10","jam":"00:15"}', 'ISO ke tanggal dan jam setempat');
const now = new Date('2026-12-10T02:00:00Z'); // 10.00 Makassar
ok(hariIniDi('Asia/Makassar', now) === '2026-12-10', 'hari ini di Makassar');
ok(hariIniDi('America/Los_Angeles', now) === '2026-12-09', 'hari ini di zona lain berbeda tanggal');
ok(hariIniDi('Asia/Makassar', new Date('2026-12-09T16:30:00Z')) === '2026-12-10', 'tengah malam lewat di Makassar sudah tanggal berikutnya');
ok(tambahHari('2026-12-31', 1) === '2027-01-01' && tambahHari('2026-03-01', -1) === '2026-02-28' && tambahHari('2028-03-01', -1) === '2028-02-29', 'tambah hari melewati bulan, tahun, dan kabisat');
ok(JSON.stringify(rentang('hari', 'Asia/Makassar', now)) === '{"dari":"2026-12-10","sampai":"2026-12-10"}', 'rentang hari ini');
ok(JSON.stringify(rentang('minggu', 'Asia/Makassar', now)) === '{"dari":"2026-12-04","sampai":"2026-12-10"}', 'rentang 7 hari');
ok(JSON.stringify(rentang('bulan', 'Asia/Makassar', now)) === '{"dari":"2026-12-01","sampai":"2026-12-10"}', 'rentang bulan ini');
ok(JSON.stringify(rentang('lalu', 'Asia/Makassar', now)) === '{"dari":"2026-11-01","sampai":"2026-11-30"}', 'rentang bulan lalu');
ok(JSON.stringify(rentang('lalu', 'Asia/Makassar', new Date('2027-01-05T02:00:00Z'))) === '{"dari":"2026-12-01","sampai":"2026-12-31"}', 'bulan lalu melewati pergantian tahun');
ok(durasi(7.5) === '7 j 30 m' && durasi(0) === '0 j 00 m' && durasi(10.5) === '10 j 30 m' && durasi(0.99) === '0 j 59 m', 'format durasi');
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);
