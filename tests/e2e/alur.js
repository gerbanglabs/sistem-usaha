const { chromium } = require('playwright');
const ExcelJS = require('exceljs');
const SP = process.env.SP || require('os').tmpdir(), BASE = 'http://127.0.0.1:3100', MOCK = 'http://127.0.0.1:54321';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); };
const set = (q) => fetch(`${MOCK}/__set?${q}`).then((r) => r.json());
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
const session = { access_token: jwt, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r', user: { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  const page = await ctx.newPage();
  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text() + (m.location().url || ''))) jsErrors.push(m.text()); });

  async function visit(path, expectText, label) {
    const resp = await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const body = await page.locator('body').innerText();
    const crashed = /Application error|Internal Server Error|This page couldn.t be found|Unhandled Runtime/i.test(body);
    ok(resp.status() === 200 && !crashed, `${label ?? path}: terbuka tanpa error (${resp.status()})`, crashed ? body.slice(0, 200) : '');
    for (const t of [].concat(expectText || [])) ok(body.includes(t), `${label ?? path}: memuat "${t}"`, body.replace(/\s+/g, ' ').slice(0, 160));
    return body;
  }

  /* ===== PEMILIK ===== */
  await set('role=owner&sesi=1&empty=0&failNext=0');
  await visit('/', ['Toko Berkah', '1.250.000', 'Naik 14% dari kemarin', 'Perlu ditindak', '2 produk hampir habis', 'Paling laku hari ini', 'Kopi sachet'], 'Beranda');
  await page.screenshot({ path: SP + '/s-beranda.png' });

  // ---- alur jual ----
  await visit('/jual', ['Kopi sachet', 'Minuman', 'Jasa antar'], 'Jual');
  ok(!(await page.locator('body').innerText()).includes('Beras lama'), 'Jual: produk nonaktif tidak tampil');
  await page.click('button[aria-label="Tambah Kopi sachet"]'); await page.click('button[aria-label="Tambah Kopi sachet"]');
  await page.click('button[aria-label="Tambah Gula 1 kg"]');
  let t = await page.locator('body').innerText();
  ok(t.includes('21.000'), 'Jual: total keranjang 21.000 (2×2.500 + 16.000)');
  await page.screenshot({ path: SP + '/s-jual.png' });
  await page.click('button[aria-label="Tambah Minyak 1 L"]', { clickCount: 4, delay: 30 }); // stok minyak hanya 3
  t = await page.locator('body').innerText();
  ok(t.includes('Stok Minyak 1 L hanya 3'), 'Jual: tidak bisa melebihi stok (pesan muncul)', t.slice(0, 120));
  await page.click('button[aria-label="Kurangi Minyak 1 L"]', { clickCount: 3, delay: 30 });
  await page.click('text=Bayar');
  await page.waitForSelector('text=Cara bayar');
  const btn = page.locator('button:has-text("Selesaikan transaksi")');
  ok(await btn.isDisabled(), 'Bayar: tombol nonaktif sebelum uang cukup');
  await page.fill('#cash', '50000');
  t = await page.locator('body').innerText();
  ok(t.includes('29.000'), 'Bayar: kembalian 29.000');
  ok(await btn.isEnabled(), 'Bayar: tombol aktif setelah uang cukup');
  await page.click('button:has-text("Tempo")');
  ok(await btn.isDisabled(), 'Bayar tempo: butuh pelanggan');
  await page.screenshot({ path: SP + '/s-bayar-tempo.png' });
  await page.click('button:has-text("Tunai")'); await page.fill('#cash', '50000');
  await fetch(`${MOCK}/__log`); // kosongkan log
  // Sinyal hilang: 2 permintaan pertama diblokir di browser (fetch gagal), yang ketiga diteruskan
  const sales = []; let gagal = 2;
  await page.route('**/rest/v1/rpc/create_sale', async (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const args = req.postDataJSON();
    if (gagal > 0) { gagal--; sales.push({ args, failed: true }); return route.abort('connectionfailed'); }
    sales.push({ args, failed: false }); return route.continue();
  });
  await page.click('button:has-text("Selesaikan transaksi")');
  await page.waitForSelector('p[role=alert]');
  t = await page.locator('p[role=alert]').innerText();
  ok(t.includes('Tidak bisa terhubung ke internet') && !t.includes('TypeError'), 'Sinyal hilang: pesan ramah berbahasa Indonesia', t);
  ok(await page.locator('button:has-text("Selesaikan transaksi")').isEnabled(), 'Sinyal hilang: tombol aktif lagi, keranjang tidak hilang');
  ok((await page.locator('text=Kopi sachet').count()) > 0, 'Sinyal hilang: isi transaksi masih ada di layar');
  await page.click('button:has-text("Selesaikan transaksi")'); // percobaan ke-2, isi sama
  await page.waitForTimeout(900);
  // isi diubah (diskon) -> kunci baru; lalu berhasil
  await page.fill('#diskon', '1000'); await page.fill('#cash', '50000');
  await page.click('button:has-text("Selesaikan transaksi")');
  await page.waitForURL('**/struk/s1');
  ok(sales.length === 3 && sales[0].failed && sales[1].failed && !sales[2].failed, 'Bayar: 3 percobaan (2 gagal, 1 berhasil)', sales.length);
  const UU = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  ok(UU.test(sales[0].args.p_id ?? ''), 'Bayar: kunci idempoten berformat UUID v4', sales[0].args.p_id);
  ok(sales[0].args.p_id === sales[1].args.p_id, 'Bayar: percobaan ulang dengan isi sama memakai KUNCI YANG SAMA (aman dari nota ganda)');
  ok(sales[2].args.p_id !== sales[1].args.p_id, 'Bayar: isi berubah (diskon) memakai kunci BARU');
  const sale = sales[2];
  ok(sale?.args.p_method === 'tunai' && sale.args.p_paid === 50000 && sale.args.p_discount === 1000 && sale.args.p_items.length === 2, 'Bayar: parameter create_sale benar', JSON.stringify(sale?.args));
  ok(!JSON.stringify(sale?.args.p_items).includes('price'), 'Bayar: harga TIDAK dikirim dari klien');
  t = await page.locator('body').innerText();
  ok(/LUNAS/.test(t) && t.includes('NB-000003') && t.includes('Kembali'), 'Struk: stempel LUNAS, nomor nota, kembalian');
  await page.screenshot({ path: SP + '/s-struk.png', fullPage: true });
  ok((await page.locator('a[href^="https://wa.me/"]').count()) === 1, 'Struk: tombol WhatsApp ada');
  ok(await page.locator('text=Batalkan transaksi ini').count() === 1, 'Struk: pemilik melihat tombol batalkan');
  // retur sebagian
  await page.click('text=Retur sebagian barang');
  ok(await page.locator('button:has-text("Catat retur")').isDisabled(), 'Retur: tombol mati sebelum jumlah dan alasan diisi');
  await page.locator('input[aria-label^="Jumlah retur"]').first().fill('1');
  await page.fill('#r-alasan', 'barang rusak');
  await page.click('button:has-text("Catat retur")');
  await page.waitForTimeout(800);
  const rl = await (await fetch('http://127.0.0.1:54321/__log')).json();
  const rr = rl.find((x) => x.rpc === 'refund_sale_items');
  ok(rr && rr.args.p_items.length === 1 && rr.args.p_items[0].qty === 1 && rr.args.p_reason === 'barang rusak' && /^[0-9a-f-]{36}$/.test(rr.args.p_id) && !JSON.stringify(rr.args).includes('price'), 'Retur: parameter benar, kunci idempotensi ada, tanpa harga dari klien', JSON.stringify(rr?.args));
  ok(await page.locator('select#kertas option').count() === 3, 'Struk: pilihan ukuran kertas (80, 58, A4)');

  // ---- halaman lain ----
  await visit('/stok', ['Semua (8)', 'Menipis (2)', 'Nonaktif', 'Gula 1 kg'], 'Stok');
  await page.screenshot({ path: SP + '/s-stok.png' });
  await page.click('button:has-text("Menipis")');
  t = await page.locator('body').innerText();
  ok(t.includes('Gula 1 kg') && t.includes('Minyak 1 L') && !t.includes('Kopi sachet'), 'Stok: filter menipis menyaring dengan benar');
  await visit('/stok?filter=menipis', ['Gula 1 kg'], 'Stok (dari tautan beranda)');
  ok((await page.locator('button:has-text("Menipis")').first().getAttribute('aria-pressed')) === 'true', 'Stok: filter awal menipis aktif');
  await visit('/produk/baru', ['Tambah produk', 'Harga jual', 'Harga modal', 'Stok awal', 'Barcode'], 'Produk baru');
  await visit('/produk/p1', ['Kopi sachet', 'Atur stok', 'Riwayat stok', 'Terjual', 'Stok awal'], 'Ubah produk');
  await page.screenshot({ path: SP + '/s-produk.png', fullPage: true });
  await visit('/uang', ['Uang masuk (30 hari)', '18.400.000', 'Bu Ani', 'Lewat 2 hari', 'Pak Budi', 'Total piutang'], 'Uang/piutang');
  await page.screenshot({ path: SP + '/s-uang.png' });
  ok((await page.locator('a[href^="https://wa.me/62"]').count()) === 1, 'Piutang: WhatsApp hanya untuk pelanggan yang punya nomor');
  await page.click('button:has-text("Catat bayar") >> nth=0');
  await page.waitForSelector('[role=dialog]');
  ok((await page.inputValue('#pb-jumlah')) === '50000', 'Piutang: jumlah awal = sisa tagihan (54.000 − 4.000)');
  await page.keyboard.press('Escape');
  ok((await page.locator('[role=dialog]').count()) === 0, 'Lembar tertutup dengan Esc');
  await visit('/uang?tab=kas', ['Kas tunai', 'Rekening bank', 'E-wallet', 'Jumlah', 'Tutup kasir hari ini'], 'Uang/kas');
  await visit('/uang?tab=riwayat', ['Listrik dan air', 'Penjualan'], 'Uang/catatan');
  await visit('/uang?catat=masuk', ['Catat uang masuk'], 'Uang (buka lembar dari beranda)');
  ok((await page.locator('[role=dialog]').count()) === 1, 'Uang: lembar catat terbuka otomatis');
  await visit('/uang/tutup', ['Tutup kasir', 'Seharusnya di laci', '1.160.000', 'Penutupan terakhir'], 'Tutup kasir');
  await page.fill('#hitung', '1154000');
  t = await page.locator('body').innerText();
  ok(t.includes('6.000') && t.includes('Alasan selisih'), 'Tutup kasir: selisih −6.000 dan alasan diminta');
  ok(await page.locator('button:has-text("Tutup kasir")').last().isDisabled(), 'Tutup kasir: tombol nonaktif tanpa alasan');
  await page.screenshot({ path: SP + '/s-tutup.png', fullPage: true });
  for (const p of ['hari', 'minggu', 'bulan']) {
    await visit(`/laporan?periode=${p}`, ['Omzet', 'Laba kotor', 'Margin', '28,0%', 'Paling laku', 'Ekspor Excel'], `Laporan ${p}`);
    ok((await page.locator('svg[role=img] rect').count()) === { hari: 24, minggu: 7, bulan: 30 }[p], `Laporan ${p}: jumlah batang grafik benar`);
  }
  await page.screenshot({ path: SP + '/s-laporan.png', fullPage: true });
  await visit('/riwayat', ['NB-000003', 'Lunas', 'Tempo', 'Batal', 'Bu Ani'], 'Riwayat');
  await visit('/lainnya', ['Toko Berkah', 'Pemilik', 'pemilik@toko.id', 'Pengaturan usaha', 'Zona waktu', 'Keluar dari akun'], 'Lainnya');
  await page.screenshot({ path: SP + '/s-lainnya.png', fullPage: true });
  await visit('/pelanggan', ['Bu Ani', 'Pak Budi', '50.000', '200.000', 'belum bayar'], 'Pelanggan');
  await visit('/struk/s1', ['NB-000003'], 'Struk langsung');

  /* ===== EKSPOR EXCEL ===== */
  const resp = await ctx.request.get(`${BASE}/api/export?periode=minggu`);
  ok(resp.status() === 200 && /spreadsheetml/.test(resp.headers()['content-type']), 'Ekspor: 200 dan tipe xlsx');
  ok(/filename="laporan-toko-berkah-minggu-\d{4}-\d{2}-\d{2}\.xlsx"/.test(resp.headers()['content-disposition'] || ''), 'Ekspor: nama berkas', resp.headers()['content-disposition']);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await resp.body());
  ok(JSON.stringify(wb.worksheets.map((w) => w.name)) === '["Ringkasan","Penjualan","Per produk","Stok"]', 'Ekspor: urutan sheet', wb.worksheets.map((w) => w.name));
  const sj = wb.getWorksheet('Penjualan');
  ok(sj.rowCount === 5, 'Ekspor: Penjualan = header + 4 nota', sj.rowCount);
  ok(sj.getCell('J2').value === 21000 && sj.getCell('H2').value === 0 && sj.getCell('I2').value === 0 && typeof sj.getCell('M2').value === 'object' && sj.getCell('M2').value.formula === 'J2-I2-L2', 'Ekspor: kolom service, pajak, dan rumus laba per nota (total - pajak - modal)');
  const rg = wb.getWorksheet('Ringkasan');
  ok(rg.getCell('A1').value === 'Toko Berkah' && rg.getCell('B5').value.formula?.includes('SUMIFS'), 'Ekspor: ringkasan memakai rumus SUMIFS');
  ok(rg.getCell('B5').value.result === 21000 + 54000 + 200000, 'Ekspor: omzet di ringkasan tidak menghitung nota batal', rg.getCell('B5').value.result);
  ok(wb.getWorksheet('Stok').rowCount >= 6, 'Ekspor: sheet Stok berisi barang bernilai persediaan');

  /* ===== KASIR (hak akses terbatas) ===== */
  await set('role=kasir');
  await visit('/laporan?periode=bulan', ['Omzet hari ini', 'Transaksi'], 'Laporan (kasir)');
  t = await page.locator('body').innerText();
  ok(!t.includes('Laba kotor') && !t.includes('Margin') && !t.includes('Piutang berjalan') && !t.includes('Ekspor Excel'), 'Kasir: laba, margin, piutang, ekspor disembunyikan');
  ok(t.includes('Omzet hari ini'), 'Kasir: periode dipaksa ke hari ini');
  ok((await page.locator('nav[aria-label], nav').filter({ hasText: '7 hari' }).count()) === 0, 'Kasir: tidak ada pilihan periode');
  await page.goto(BASE + '/produk/baru', { waitUntil: 'networkidle' });
  ok(new URL(page.url()).pathname === '/stok', 'Kasir: /produk/baru dialihkan ke /stok');
  ok((await page.locator('a[href^="/produk/"]').count()) === 0, 'Kasir: baris stok tidak bisa dibuka untuk diubah');
  const r403 = await ctx.request.get(`${BASE}/api/export?periode=hari`);
  ok(r403.status() === 403, 'Kasir: ekspor ditolak 403', r403.status());
  await visit('/lainnya', ['Kasir', 'Pengaturan usaha hanya bisa diubah oleh pemilik'], 'Lainnya (kasir)');
  await visit('/', ['Riwayat nota'], 'Beranda (kasir)');
  ok((await page.locator('text=Tambah produk').count()) === 0, 'Kasir: tombol tambah produk tidak muncul di beranda');
  await visit('/struk/s1', ['NB-000003'], 'Struk (kasir)');
  ok((await page.locator('text=Batalkan transaksi ini').count()) === 0, 'Kasir: tidak melihat tombol batalkan');

  /* ===== KONDISI KOSONG & KASIR BELUM DIBUKA ===== */
  await set('role=owner&empty=1&sesi=1');
  await visit('/', ['Belum ada penjualan hari ini', 'Semua aman'], 'Beranda kosong');
  await set('role=owner&empty=1&sesi=0');
  await visit('/', ['Kasir belum dibuka', 'Buka kasir'], 'Beranda (kasir belum dibuka)');
  await visit('/jual', ['Belum ada produk', 'Tambah produk'], 'Jual kosong');
  await visit('/stok', ['Belum ada produk'], 'Stok kosong');
  await visit('/uang', ['Tidak ada piutang'], 'Piutang kosong');
  await visit('/uang/tutup', ['Buka kasir', 'Modal awal di laci'], 'Buka kasir');
  await visit('/riwayat', ['Belum ada nota'], 'Riwayat kosong');
  await visit('/pelanggan', ['Belum ada pelanggan'], 'Pelanggan kosong');
  await visit('/laporan', ['Belum ada penjualan pada periode ini'], 'Laporan kosong');
  await page.screenshot({ path: SP + '/s-kosong.png' });

  await set('role=owner&empty=0&sesi=1');
  console.log('\nError JS di browser:', jsErrors.length ? jsErrors : 'tidak ada');
  console.log(`\n${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail || jsErrors.length ? 1 : 0);
})().catch((e) => { console.error('SKRIP ERROR', e); process.exit(2); });
