// E2E mode offline kasir (butuh build produksi: service worker hanya aktif di produksi).
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100', MOCK = 'http://127.0.0.1:54321';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); };
const set = (q) => fetch(`${MOCK}/__set?${q}`).then((r) => r.json());
const logs = () => fetch(`${MOCK}/__log`).then((r) => r.json());
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
const session = { access_token: jwt, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session).replace(/^/, ''), url: BASE }]);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => d.accept());
  const text = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const antrean = () => page.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('sistem-usaha-offline'); r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('antrean')) return res([]); const q = db.transaction('antrean').objectStore('antrean').getAll(); q.onsuccess = () => res(q.result); }; r.onerror = () => rej(r.error); }));
  async function jual() {
    await page.click('button[aria-label="Tambah Kopi sachet"]');
    await page.click('button[aria-label="Tambah Kopi sachet"]');
    await page.click('text=Bayar');
    await page.waitForSelector('text=Cara bayar');
    await page.fill('#cash', '10000');
  }

  console.log('\n== Service worker & cache ==');
  await set('rejectSale=0&selisih=0'); await logs();
  await page.goto(BASE + '/jual', { waitUntil: 'networkidle' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(2500);
  const keys = await page.evaluate(async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname); return o; });
  const semua = Object.values(keys).flat();
  ok(semua.some((u) => u === '/jual'), 'SW: halaman /jual tersimpan untuk offline', JSON.stringify(keys).slice(0, 300));
  ok(!semua.some((u) => /^\/(api|auth|rest)/.test(u)), 'SW: tidak ada /api, /auth, /rest di cache');
  ok(!semua.some((u) => u === '/uang' || u === '/laporan' || u === '/tim'), 'SW: halaman sensitif lain tidak di-cache');

  console.log('\n== Jual saat offline ==');
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForSelector('text=Tanpa internet', { timeout: 8000 }).catch(() => {});
  let t = await text();
  ok(/Tanpa internet/.test(t) && t.includes('Kopi sachet'), 'Halaman jual terbuka offline dengan pita "Tanpa internet"', t.slice(0, 150));
  await jual();
  const btn = page.getByRole('button', { name: 'Simpan di perangkat', exact: true });
  ok(await btn.isEnabled(), 'Tombol berubah jadi "Simpan di perangkat"');
  await btn.click();
  await page.waitForSelector('text=Tersimpan di perangkat');
  let q = await antrean();
  ok(q.length === 1 && q[0].status === 'menunggu' && q[0].userId === UID, 'Antrean IndexedDB berisi 1 penjualan menunggu milik user', JSON.stringify(q).slice(0, 200));
  ok(JSON.stringify(q[0].payload.p_items).indexOf('price') < 0, 'Antrean tidak membawa harga (server yang menentukan)');
  t = await text();
  ok(t.includes('5.000'), 'Struk lokal menampilkan total 5.000');
  await page.click('text=Transaksi baru');
  t = await text();
  ok(/1 penjualan menunggu|\(1 menunggu\)/.test(t), 'Pita menampilkan 1 menunggu', t.slice(0, 160));
  // stok tercadangkan: stok kopi sachet sisa dikurangi 2 di layar
  const sisa = await page.locator('button[aria-label="Tambah Kopi sachet"]').count();
  ok(sisa === 1, 'Produk masih tampil setelah transaksi baru');
  ok((await logs()).filter((l) => l.rpc === 'create_sale').length === 0, 'Tidak ada panggilan create_sale selama offline');

  console.log('\n== Sinkron saat online ==');
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  for (let i = 0; i < 100 && (await antrean()).length; i++) await page.waitForTimeout(200);
  const lg = (await logs()).filter((l) => l.rpc === 'create_sale');
  ok(lg.length === 1 && lg[0].args.p_id === q[0].id, 'Terkirim sekali dengan p_id yang sama (idempoten)', JSON.stringify(lg).slice(0, 200));
  ok((await antrean()).length === 0, 'Antrean kosong setelah terkirim');

  console.log('\n== Ditolak server & selisih ==');
  await set('rejectSale=1');
  await ctx.setOffline(true); await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await jual(); await page.getByRole('button', { name: 'Simpan di perangkat', exact: true }).click(); await page.waitForSelector('text=Tersimpan di perangkat'); await page.click('text=Transaksi baru');
  await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForSelector('text=perlu dicek', { timeout: 15000 }).catch(() => {});
  q = await antrean();
  ok(q.length === 1 && q[0].status === 'gagal', 'Penolakan server → status gagal, data tidak hilang', JSON.stringify(q).slice(0, 160));
  await page.click('text=Lihat');
  t = await text();
  ok(t.includes('Ditolak server') && /Stok/.test(t), 'Sheet antrean menjelaskan penolakan');
  await page.click('button:has-text("Hapus")');
  await page.waitForTimeout(400);
  ok((await antrean()).length === 0, 'Hapus mengosongkan antrean');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if (await page.locator('[role=dialog]').count()) await page.mouse.click(195, 20);
  ok((await page.locator('[role=dialog]').count()) === 0, 'Sheet antrean tertutup');

  await set('rejectSale=0&selisih=1');
  await ctx.setOffline(true); await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await jual(); await page.getByRole('button', { name: 'Simpan di perangkat', exact: true }).click(); await page.waitForSelector('text=Tersimpan di perangkat'); await page.click('text=Transaksi baru');
  await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForSelector('text=perlu dicek', { timeout: 15000 }).catch(() => {});
  q = await antrean();
  ok(q.length === 1 && q[0].status === 'selisih', 'Total server berbeda → status selisih (tidak dibuang diam-diam)', JSON.stringify(q).slice(0, 160));
  await set('selisih=0');

  console.log('\n== Keluar saat ada antrean ==');
  await page.goto(BASE + '/lainnya', { waitUntil: 'networkidle' });
  // buat antrean menunggu baru
  await page.evaluate(() => new Promise((res) => { const o = indexedDB.open('sistem-usaha-offline'); o.onsuccess = () => { const s = o.result.transaction('antrean', 'readwrite').objectStore('antrean'); s.clear(); s.put({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', userId: '11111111-1111-1111-1111-111111111111', businessId: 'b', createdAt: new Date().toISOString(), payload: { p_business: 'b', p_items: [], p_method: 'tunai', p_paid: 0, p_customer: null, p_discount: 0, p_due: null }, ringkas: { total: 1, kembalian: 0, metode: 'tunai', baris: [] }, status: 'menunggu', percobaan: 0 }); s.put({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', userId: 'orang-lain', businessId: 'b', createdAt: new Date().toISOString(), payload: {}, ringkas: { total: 1, kembalian: 0, metode: 'tunai', baris: [] }, status: 'menunggu', percobaan: 0 }); o.result.transaction('antrean').oncomplete = res; s.transaction.oncomplete = res; }; }));
  await logs();
  await ctx.setOffline(true);
  await page.click('button:has-text("Keluar dari akun")');
  await page.waitForSelector('text=Masih ada penjualan di perangkat');
  ok(true, 'Keluar dengan antrean → peringatan muncul');
  await page.click('button:has-text("Batal")');
  ok(/lainnya/.test(page.url()), 'Batal tetap di halaman');
  ok((await antrean()).some((r) => r.userId === UID), 'Antrean tetap ada setelah batal');
  await ctx.setOffline(false);

  console.log('\n== Hasil ==');
  ok(errs.length === 0, 'Tidak ada error JavaScript', errs.join(' | ').slice(0, 300));
  console.log(`\nOffline: ${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
