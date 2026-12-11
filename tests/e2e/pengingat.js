// E2E halaman Pengingat (pesan WhatsApp terisi, tanpa kirim otomatis). Memakai Supabase tiruan.
const { chromium } = require('playwright');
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

  console.log('\n== Pengingat (pemilik) ==');
  await set('role=owner&exp=1');
  await page.goto(BASE + '/pengingat', { waitUntil: 'domcontentloaded' });
  await page.getByText('Ringkasan hari ini').first().waitFor();
  let t = await body();
  ok(/Aplikasi tidak mengirim apa pun otomatis/.test(t), 'dinyatakan jelas: tidak ada pengiriman otomatis');
  const rs = await page.getByTestId('ringkasan').innerText();
  ok(/Toko Berkah/.test(rs) && /Penjualan: Rp\s?1\.250\.000/.test(rs) && /transaksi/.test(rs) && /Laba kotor/.test(rs) && /Piutang berjalan/.test(rs), 'ringkasan memuat penjualan, laba, piutang', rs);
  ok(/Stok hampir habis \(\d+\)/.test(rs) && /Hampir kedaluwarsa: Air mineral/.test(rs), 'ringkasan memuat stok menipis dan kedaluwarsa');
  const wa = await page.getByRole('link', { name: 'Kirim lewat WhatsApp' }).getAttribute('href');
  ok(/^https:\/\/wa\.me\/\?text=/.test(wa) && decodeURIComponent(wa.split('text=')[1]).includes('Toko Berkah'), 'tautan WhatsApp tanpa nomor (pemilik memilih kontak) berisi ringkasan');
  ok(await page.getByRole('link', { name: 'Kirim lewat WhatsApp' }).getAttribute('target') === '_blank' && /noopener/.test(await page.getByRole('link', { name: 'Kirim lewat WhatsApp' }).getAttribute('rel')), 'tautan WhatsApp aman (noopener)');
  ok(/Tagihan pelanggan lewat jatuh tempo/.test(t) && /Tagih lewat WhatsApp sekaligus/.test(t), 'bagian tagihan pelanggan menautkan ke penagihan massal');
  ok(/Daftar belanja/.test(t) && await page.getByRole('link', { name: 'Kirim ke pemasok' }).count() === 1, 'daftar belanja stok menipis tersedia');
  const bel = decodeURIComponent((await page.getByRole('link', { name: 'Kirim ke pemasok' }).getAttribute('href')).split('text=')[1]);
  ok(/Mohon dikirim/.test(bel) && /- .+ \(sisa/.test(bel), 'pesan belanja berisi daftar barang dan sisa stok', bel);
  ok(/CV Maju Jaya/.test(t) && /PB-000002/.test(t) && /Lewat 3 hari/.test(t) && /Rp\s?400\.000/.test(t), 'hutang pemasok yang lewat jatuh tempo tampil dengan sisa 400.000');
  ok(!/PB-000001/.test(t), 'hutang yang sudah lunas tidak tampil');
  const wp = await page.locator('a[href^="https://wa.me/081111"], a[href^="https://wa.me/6281111"]').first().getAttribute('href');
  ok(wp && decodeURIComponent(wp).includes('PB-000002'), 'WhatsApp ke pemasok memakai nomornya dan menyebut nomor pembelian', wp);
  await page.screenshot({ path: `${SP}/pengingat.png`, fullPage: true });

  console.log('\n== Akses dan tautan ==');
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.getByText('Perlu ditindak').first().waitFor();
  ok(await page.getByRole('link', { name: 'Kirim pengingat' }).count() === 1, 'beranda: tautan Kirim pengingat untuk pemilik');
  await page.goto(BASE + '/lainnya', { waitUntil: 'domcontentloaded' });
  ok(/Pengingat dan ringkasan WhatsApp/.test(await body()), 'Lainnya: menu Pengingat ada');
  await set('role=kasir');
  await page.goto(BASE + '/pengingat', { waitUntil: 'domcontentloaded' });
  await page.waitForURL(/\/lainnya$/);
  ok(/\/lainnya$/.test(page.url()), 'kasir dialihkan dari halaman Pengingat');
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.getByText('Perlu ditindak').first().waitFor();
  ok(await page.getByRole('link', { name: 'Kirim pengingat' }).count() === 0, 'beranda: kasir tidak melihat tautan');
  await set('role=owner&exp=0');

  ok(errs.length === 0, 'tidak ada galat konsol', errs.join(' | '));
  console.log(`\n${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
