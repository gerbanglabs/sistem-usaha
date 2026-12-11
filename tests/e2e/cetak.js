// E2E cetak langsung ke printer thermal. Web Bluetooth ditiru di browser (tidak ada printer sungguhan di sini).
const { chromium } = require('playwright');
const SP = process.env.SP || require('os').tmpdir(), BASE = 'http://127.0.0.1:3100', MOCK = 'http://127.0.0.1:54321';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
const session = { access_token: jwt, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
const set = (q) => fetch(`${MOCK}/__set?${q}`);

// printer palsu: mencatat setiap paket byte yang ditulis
const PRINTER_PALSU = () => {
  window.__bt = { paket: [], minta: 0, mode: 'ok', batasPaket: 9999 };
  const char = {
    properties: { write: true, writeWithoutResponse: true },
    async writeValueWithoutResponse(v) {
      if (window.__bt.mode === 'putus') throw new Error('GATT putus');
      if (v.length > window.__bt.batasPaket) throw new Error('GATT Error: invalid attribute length');
      window.__bt.paket.push(Array.from(v));
    },
  };
  const device = {
    gatt: { connected: false, async connect() { this.connected = true; return { async getPrimaryServices() { return [{ async getCharacteristics() { return [char]; } }]; } }; } },
    addEventListener() {},
  };
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { async requestDevice(o) {
    window.__bt.minta++; window.__bt.opsi = o;
    if (window.__bt.mode === 'batal') { const e = new Error('User cancelled the requestDevice() chooser.'); e.name = 'NotFoundError'; throw e; }
    return device;
  } } });
};

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const newPage = async (ctx) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text() + (m.location().url || ''))) errs.push(m.text()); }); return p; };
  await set('role=owner&cafe=0&bills=0');

  console.log('\n== Struk ke printer Bluetooth ==');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  await ctx.addInitScript(PRINTER_PALSU);
  const page = await newPage(ctx);
  await page.goto(BASE + '/struk/s1', { waitUntil: 'networkidle' });
  const bt = () => page.evaluate(() => window.__bt);
  const gabung = (paket) => paket.flat();
  const teks = (bytes) => Buffer.from(bytes).toString('latin1');
  ok(await page.locator('[data-cetak-bt]').count() === 1, 'panel cetak thermal tampil di halaman struk');
  await page.screenshot({ path: `${SP}/cetak-struk.png`, fullPage: true });
  await page.getByRole('button', { name: 'Cetak lewat Bluetooth' }).click();
  await page.waitForFunction(() => window.__bt.paket.length > 0 && !document.querySelector('[data-cetak-bt] button[disabled]'), null, { timeout: 8000 });
  let s = await bt();
  let data = gabung(s.paket);
  ok(s.minta === 1 && s.opsi.acceptAllDevices === true && s.opsi.optionalServices.includes('000018f0-0000-1000-8000-00805f9b34fb'), 'memilih printer sekali, dengan daftar layanan printer umum');
  ok(data[0] === 0x1b && data[1] === 0x40 && /NB-000003/.test(teks(data)) && /Toko Berkah/.test(teks(data)) && /TOTAL/.test(teks(data)), 'byte ESC/POS terkirim: reset, nama usaha, nomor nota, total');
  ok(s.paket.every((p) => p.length <= 100), 'paket tidak lebih dari 100 byte', Math.max(...s.paket.map((p) => p.length)));
  ok(/Struk dikirim ke printer/.test(await page.locator('body').innerText()), 'ada konfirmasi setelah terkirim');
  const sama1 = data.join(',');

  // cetak lagi: tidak memilih printer lagi
  await page.getByRole('button', { name: 'Cetak lewat Bluetooth' }).click();
  await page.waitForFunction(() => window.__bt.paket.length > 1 && !document.querySelector('[data-cetak-bt] button[disabled]'), null, { timeout: 8000 });
  s = await bt();
  ok(s.minta === 1, 'cetak kedua memakai printer yang sama tanpa memilih ulang');

  // lebar 80 mm dan pemotong
  await page.evaluate(() => { window.__bt.paket = []; });
  await page.getByLabel('Lebar kertas').selectOption('48');
  await page.getByLabel('Printer punya pemotong').check();
  await page.getByRole('button', { name: 'Cetak lewat Bluetooth' }).click();
  await page.waitForFunction(() => window.__bt.paket.length > 0 && !document.querySelector('[data-cetak-bt] button[disabled]'), null, { timeout: 8000 });
  data = gabung((await bt()).paket);
  const baris = teks(data).split('\n');
  ok(data.slice(-4).join(',') === '29,86,66,0' && baris.some((l) => l.includes('-'.repeat(48))), 'kertas 80 mm: garis 48 karakter dan perintah potong di akhir');
  await page.reload({ waitUntil: 'networkidle' });
  ok(await page.getByLabel('Lebar kertas').inputValue() === '48' && await page.getByLabel('Printer punya pemotong').isChecked(), 'pilihan lebar dan pemotong diingat di perangkat');

  // paket besar ditolak → lanjut paket kecil tanpa mencetak ganda
  await page.getByLabel('Lebar kertas').selectOption('32');
  await page.getByLabel('Printer punya pemotong').uncheck();
  await page.evaluate(() => { window.__bt.paket = []; window.__bt.batasPaket = 20; });
  await page.getByRole('button', { name: 'Cetak lewat Bluetooth' }).click();
  await page.waitForFunction(() => window.__bt.paket.length > 3 && !document.querySelector('[data-cetak-bt] button[disabled]'), null, { timeout: 15000 });
  s = await bt();
  ok(s.paket.every((p) => p.length <= 20) && gabung(s.paket).join(',') === sama1, 'MTU kecil: paket 20 byte, isi persis sama dan tidak tercetak ganda');

  // gagal di tengah jalan
  await page.evaluate(() => { window.__bt.paket = []; window.__bt.batasPaket = 9999; window.__bt.mode = 'putus'; });
  await page.getByRole('button', { name: 'Cetak lewat Bluetooth' }).click();
  await page.locator('[data-cetak-bt] p[role=alert]').waitFor({ timeout: 8000 });
  ok(/terputus/.test(await page.locator('[data-cetak-bt] p[role=alert]').innerText()), 'putus di tengah: pesan jelas, tidak diam saja');

  // pengguna membatalkan pemilihan printer
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx2.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  await ctx2.addInitScript(PRINTER_PALSU); await ctx2.addInitScript(() => { window.__bt.mode = 'batal'; });
  const p2 = await newPage(ctx2);
  await p2.goto(BASE + '/struk/s1', { waitUntil: 'networkidle' });
  await p2.getByRole('button', { name: 'Cetak lewat Bluetooth' }).click();
  await p2.locator('[data-cetak-bt] p[role=alert]').waitFor({ timeout: 8000 });
  ok(/dibatalkan/.test(await p2.locator('[data-cetak-bt] p[role=alert]').innerText()), 'pilih printer dibatalkan: pesan ramah');

  // browser tanpa Bluetooth, dan Android (RawBT)
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx3.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  await ctx3.addInitScript(() => { Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: undefined }); delete Navigator.prototype.bluetooth; try { delete navigator.bluetooth; } catch {} });
  const p3 = await newPage(ctx3);
  await p3.goto(BASE + '/struk/s1', { waitUntil: 'networkidle' });
  const tanpaBt = await p3.evaluate(() => !('bluetooth' in navigator));
  if (tanpaBt) ok(await p3.getByRole('button', { name: 'Cetak lewat Bluetooth' }).isDisabled() && /iPhone dan iPad belum didukung/.test(await p3.locator('body').innerText()) && await p3.locator('[data-rawbt]').count() === 0, 'tanpa Web Bluetooth: tombol mati dengan penjelasan, tombol cetak biasa tetap ada');
  else ok(true, 'tanpa Web Bluetooth: (browser uji tetap menyediakan bluetooth, dilewati)');
  ok(await p3.getByRole('button', { name: 'Cetak struk' }).count() === 1, 'tombol Cetak struk biasa tetap ada');

  const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' });
  await ctx4.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  const p4 = await newPage(ctx4);
  await p4.goto(BASE + '/struk/s1', { waitUntil: 'networkidle' });
  const href = await p4.locator('[data-rawbt]').getAttribute('href');
  ok(/^rawbt:base64,/.test(href) && Buffer.from(href.slice(12), 'base64')[0] === 0x1b && /NB-000003/.test(Buffer.from(href.slice(12), 'base64').toString('latin1')), 'Android: tautan RawBT memuat byte struk yang sama');

  // tiket dapur
  console.log('\n== Tiket dapur ke printer Bluetooth ==');
  await set('role=owner&cafe=1&bills=1');
  await page.addInitScript(() => { window.print = () => { window.__dicetak = (window.__dicetak || 0) + 1; }; });
  await page.goto(BASE + '/jual', { waitUntil: 'networkidle' });
  await page.evaluate(() => { window.__bt.mode = 'ok'; window.__bt.paket = []; });
  await page.click('button:has-text("Meja 5")');
  await page.click('button:has-text("Pesanan"):not([aria-label])');
  await page.click('button:has-text("Cetak ke dapur")');
  const dlg = page.locator('[role=dialog][aria-label="Tiket dapur"]');
  await dlg.waitFor();
  await dlg.getByRole('button', { name: 'Cetak lewat Bluetooth' }).click();
  await page.waitForFunction(() => window.__bt.paket.length > 0, null, { timeout: 8000 });
  await page.waitForTimeout(800);
  const tk = teks(gabung((await bt()).paket));
  ok(/Meja 5/.test(tk) && /2 x Teh celup/.test(tk) && /less sugar/.test(tk) && tk.includes('\x1d\x21\x11'), 'tiket dapur terkirim dengan tulisan besar');
  ok((await page.evaluate(() => window.__dicetak || 0)) === 0, 'cetak Bluetooth tidak memanggil dialog cetak browser');
  ok(await dlg.count() === 0, 'tiket ditutup dan ditandai sudah dicetak setelah berhasil');
  await set('cafe=0&bills=0&role=owner');

  ok(errs.length === 0, 'tidak ada error JavaScript atau pelanggaran CSP', errs.join('|').slice(0, 300));
  console.log(`\nCetak: ${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
