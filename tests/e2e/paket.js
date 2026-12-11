// E2E produk paket: formulir, editor isi paket, label di daftar stok. Memakai Supabase tiruan.
const { chromium } = require('playwright');
const SP = process.env.SP || require('os').tmpdir(), BASE = 'http://127.0.0.1:3100', MOCK = 'http://127.0.0.1:54321';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
const session = { access_token: jwt, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
const set = (q) => fetch(`${MOCK}/__set?${q}`);
const logs = () => fetch(`${MOCK}/__log`).then((r) => r.json());

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text() + (m.location().url || ''))) errs.push(m.text()); });
  const body = () => page.locator('body').innerText().then((t) => t.replace(/\s+/g, ' '));
  await set('role=owner&paket=1&resep=0&cafe=0'); await logs();

  console.log('\n== Editor isi paket ==');
  await page.goto(BASE + '/produk/p2', { waitUntil: 'networkidle' });
  let t = await body();
  ok(/Isi paket/.test(t) && /Kopi sachet/.test(t) && /Mi instan/.test(t), 'halaman barang paket menampilkan Isi paket dan isinya');
  ok(/Beli satuan: Rp\s?9\.500/.test(t) && /Harga paket: Rp\s?8\.000/.test(t) && /hemat Rp\s?1\.500/.test(t), 'ringkasan: beli satuan 9.500, paket 8.000, pelanggan hemat 1.500', t.match(/Beli satuan.{0,120}/)?.[0]);
  ok(await page.getByLabel('Paket (gabungan beberapa barang)').isChecked?.().catch(() => false) || /Paket \(gabungan/.test(t), 'formulir memuat pilihan Paket');
  ok(!/Hitung stok barang ini/.test(t) && !/Stok awal/.test(t) && !/Ingatkan jika sisa/.test(t), 'paket tidak menawarkan stok sendiri');
  ok(!/Takaran per porsi/.test(t) && /Jumlah per paket/.test(t) && /Barang isi paket/.test(t), 'istilah paket (bukan resep) dipakai di editor');
  ok(!(await page.locator('#resep-bahan option:has-text("Kopi sachet")').count()) && (await page.locator('#resep-bahan option:has-text("Gula 1 kg")').count()) === 1, 'isi yang sudah ada tidak ditawarkan lagi; barang lain bisa dipilih');
  ok(!(await page.locator('#resep-bahan option:has-text("Teh celup")').count()), 'paket tidak ditawarkan sebagai isi dirinya sendiri');
  await page.screenshot({ path: `${SP}/paket-editor.png`, fullPage: true });
  await logs();
  await page.selectOption('#resep-bahan', 'p5');
  await page.fill('#resep-qty', '3');
  await page.click('button:has-text("Tambah ke paket")');
  await page.waitForTimeout(600);
  const rw = (await logs()).find((x) => x.write === 'POST' && x.table === 'recipe_items');
  ok(rw && /"product_id":"p2"/.test(rw.body) && /"ingredient_id":"p5"/.test(rw.body) && /"qty":3/.test(rw.body), 'menambah isi menulis ke recipe_items', JSON.stringify(rw));
  await page.click('button[aria-label="Hapus Kopi sachet dari paket"]');
  await page.waitForTimeout(600);
  ok((await logs()).some((x) => x.write === 'DELETE' && x.table === 'recipe_items'), 'mengeluarkan isi dari paket menghapus baris isi');
  await page.click('button:has-text("Simpan perubahan")');
  await page.waitForTimeout(700);
  const up = (await logs()).find((x) => x.write === 'PATCH' && x.table === 'products');
  ok(up && /"paket":true/.test(up.body) && /"track_stock":false/.test(up.body), 'menyimpan barang paket: paket=true dan track_stock=false', JSON.stringify(up));

  console.log('\n== Barang baru jadi paket ==');
  await page.goto(BASE + '/produk/baru', { waitUntil: 'networkidle' });
  await page.getByLabel('Paket (gabungan beberapa barang)').check().catch(async () => { await page.getByText('Paket (gabungan beberapa barang)').click(); });
  t = await body();
  ok(/Simpan dulu, lalu atur isi paketnya/.test(t) && !/Stok awal/.test(t) && !/Bahan baku \(tidak dijual/.test(t), 'barang baru: pilih Paket menyembunyikan stok dan bahan baku, memberi petunjuk');
  await page.fill('#fNama', 'Paket Hemat').catch(async () => { await page.getByLabel(/Nama/).first().fill('Paket Hemat'); });
  await page.getByLabel(/Harga jual/).fill('15000');
  await logs();
  await page.click('button:has-text("Simpan")');
  await page.waitForTimeout(800);
  const ins = (await logs()).find((x) => x.write === 'POST' && x.table === 'products');
  ok(ins && /"paket":true/.test(ins.body) && /"track_stock":false/.test(ins.body) && /"bahan":false/.test(ins.body), 'barang baru tersimpan sebagai paket tanpa stok', JSON.stringify(ins));

  console.log('\n== Daftar stok dan kasir ==');
  await page.goto(BASE + '/stok', { waitUntil: 'networkidle' });
  t = await body();
  ok(/Teh celup\s*Paket/.test(t) && /Stok mengikuti isinya/.test(t), 'daftar stok menandai Paket dan menjelaskan stoknya');
  await page.goto(BASE + '/jual', { waitUntil: 'networkidle' });
  ok(/Teh celup/.test(await body()), 'paket muncul di layar Jual seperti barang biasa');

  await set('paket=0&role=owner');
  await page.goto(BASE + '/produk/p2', { waitUntil: 'networkidle' });
  t = await body();
  ok(!/Isi paket/.test(t) && /Hitung stok barang ini/.test(t), 'barang biasa tidak terpengaruh: tidak ada Isi paket, pilihan stok tetap ada');

  ok(errs.length === 0, 'tidak ada error JavaScript atau pelanggaran CSP', errs.join('|').slice(0, 300));
  console.log(`\nPaket: ${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
