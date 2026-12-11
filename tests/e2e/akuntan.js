// E2E laporan akuntan, prive, dan modal. Memakai Supabase tiruan.
const { chromium } = require('playwright');
const ExcelJS = require('exceljs');
const SP = process.env.SP || require('os').tmpdir(), BASE = 'http://127.0.0.1:3100', MOCK = 'http://127.0.0.1:54321';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
const session = { access_token: jwt, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
const set = (q) => fetch(`${MOCK}/__set?${q}`);

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text() + (m.location().url || ''))) errs.push(m.text()); });
  const body = () => page.locator('body').innerText().then((t) => t.replace(/\s+/g, ' '));
  const api = (u) => ctx.request.get(BASE + u);

  console.log('\n== Halaman laporan akuntan ==');
  await set('role=owner');
  await page.goto(BASE + '/laporan/akuntan?bulan=2026-03', { waitUntil: 'domcontentloaded' });
  await page.getByText('Laba rugi 2026-03').waitFor();
  let t = await body();
  ok(/Penjualan bersih/.test(t) && /Rp\s?6\.000\.000/.test(t) && /Rp\s?2\.300\.000/.test(t), 'laba rugi bulan tampil');
  ok(/Setoran modal/.test(t) && /Rp\s?1\.000\.000/.test(t) && /Prive/.test(t) && /Rp\s?250\.000/.test(t), 'modal dan prive tampil terpisah dari laba');
  ok(/Rp\s?3\.000\.000/.test(t) && /Rp\s?1\.500\.000/.test(t) && /Awal/.test(t), 'saldo kas tiap akun tampil');
  ok(/bukan laporan keuangan yang diaudit/.test(t), 'batasan dinyatakan jelas');
  const link = await page.locator('a[href^="/api/export/akuntan"]').getAttribute('href');
  ok(link === '/api/export/akuntan?bulan=2026-03', 'tombol unduh memakai bulan terpilih', link);
  await page.screenshot({ path: `${SP}/akuntan.png`, fullPage: true });
  await page.goto(BASE + '/laporan/akuntan?bulan=ngawur', { waitUntil: 'domcontentloaded' });
  await page.locator('#ak-bulan').waitFor();
  ok(/^\d{4}-\d{2}$/.test(await page.locator('#ak-bulan').inputValue()), 'bulan tidak valid kembali ke bulan ini');
  await page.goto(BASE + '/laporan', { waitUntil: 'domcontentloaded' });
  ok(await page.getByRole('link', { name: 'Laporan bulanan untuk akuntan' }).count() === 1, 'ada tautan dari halaman Laporan');

  console.log('\n== Unduh Excel ==');
  const r = await api('/api/export/akuntan?bulan=2026-03');
  ok(r.status() === 200 && /spreadsheetml/.test(r.headers()['content-type']) && /akuntan-.*-2026-03\.xlsx/.test(r.headers()['content-disposition']), 'unduhan xlsx dengan nama berisi bulan');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await r.body());
  const nama = wb.worksheets.map((w) => w.name);
  ok(['Ringkasan', 'Saldo kas', 'Penjualan', 'Rincian barang', 'Pembelian', 'Buku kas', 'Modal dan prive', 'Piutang saat ini', 'Hutang saat ini'].every((n) => nama.includes(n)), 'semua sheet ada', nama.join(','));
  const sm = wb.getWorksheet('Ringkasan');
  const teks = []; sm.eachRow((row) => teks.push(row.values.slice(1).join('|')));
  const semua = teks.join('\n');
  ok(/Laba bersih\|2300000/.test(semua) && /Prive \(diambil pemilik\)\|250000/.test(semua) && /Setoran modal\|1000000/.test(semua), 'ringkasan memuat laba, prive, setoran modal');
  ok(/2026-03-01 s\/d 2026-03-31/.test(semua), 'periode tertulis');
  ok(/Biaya: '=SUM\(A1\)\|100000/.test(semua), 'kategori berawalan = diberi apostrof (aman dari rumus)');
  ok(/bukan laporan keuangan yang diaudit/.test(semua) && /tanggal ekspor/.test(semua), 'catatan batasan ada di file');
  const kas = wb.getWorksheet('Saldo kas');
  ok(kas.getCell('E2').result === 3000000 && kas.getCell('A2').value === 'tunai' && kas.getCell('E3').result === 1500000, 'saldo akhir kas dihitung rumus awal+masuk-keluar');
  const pj = wb.getWorksheet('Penjualan');
  ok(pj.rowCount >= 2 && pj.getRow(1).getCell(1).value === 'Nomor nota', 'sheet penjualan berisi nota');
  const md = wb.getWorksheet('Modal dan prive');
  ok(md.getRow(1).getCell(2).value === 'Jenis', 'sheet modal dan prive punya kepala tabel');

  console.log('\n== Validasi dan akses ==');
  ok((await api('/api/export/akuntan?bulan=2026-13')).status() === 400, 'bulan tidak valid → 400');
  ok((await api('/api/export/akuntan')).status() === 400, 'tanpa bulan → 400');
  ok((await api("/api/export/akuntan?bulan=2026-03'%3Bdrop")).status() === 400, 'bulan berisi karakter aneh → 400');
  await set('role=kasir');
  ok((await api('/api/export/akuntan?bulan=2026-03')).status() === 403, 'kasir ditolak (403)');
  await page.goto(BASE + '/laporan/akuntan', { waitUntil: 'domcontentloaded' });
  await page.waitForURL(/\/laporan$/);
  ok(/\/laporan$/.test(page.url()), 'kasir diarahkan keluar dari halaman akuntan');
  await page.goto(BASE + '/laporan', { waitUntil: 'domcontentloaded' });
  ok(await page.getByRole('link', { name: 'Laporan bulanan untuk akuntan' }).count() === 0, 'kasir tidak melihat tautan');
  const anon = await (await chromium.launch()).newContext();
  ok((await anon.request.get(BASE + '/api/export/akuntan?bulan=2026-03', { maxRedirects: 0 })).status() !== 200, 'tanpa login ditolak');

  console.log('\n== Prive di Catat uang ==');
  await set('role=owner');
  await page.goto(BASE + '/uang', { waitUntil: 'domcontentloaded' });
  await page.getByText('Uang keluar (30 hari)').waitFor();
  await page.waitForTimeout(1500); // tunggu hidrasi
  await page.getByText('Uang keluar (30 hari)').click();
  await page.getByRole('button', { name: 'Prive', exact: true }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: 'Prive', exact: true }).click();
  await page.getByText(/tidak dihitung sebagai biaya/i).waitFor({ timeout: 5000 }).catch(() => {});
  ok(/tidak dihitung sebagai biaya/i.test(await body()), 'pilih Prive: penjelasan tampil');
  await page.getByRole('button', { name: 'Batal' }).click().catch(() => {});

  await set('role=kasir');
  await page.goto(BASE + '/uang', { waitUntil: 'domcontentloaded' });
  await page.getByText('Uang keluar (30 hari)').waitFor();
  await page.waitForTimeout(1500);
  await page.getByText('Uang keluar (30 hari)').click();
  await page.getByRole('button', { name: 'Belanja bahan', exact: true }).waitFor({ timeout: 8000 });
  ok(await page.getByRole('button', { name: 'Prive', exact: true }).count() === 0, 'kasir tidak melihat kategori Prive');
  await set('role=owner');

  ok(errs.length === 0, 'tidak ada galat konsol', errs.join(' | '));
  console.log(`\n${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
