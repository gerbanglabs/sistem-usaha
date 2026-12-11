// E2E tahap 2: tim, pembelian, aktivitas, usaha ganda, header keamanan, dan serangan dari sisi web.
const { chromium } = require('playwright');
const ExcelJS = require('exceljs');
const SP = process.env.SP || require('os').tmpdir(), BASE = 'http://127.0.0.1:3100', MOCK = 'http://127.0.0.1:54321';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); };
const set = (q) => fetch(`${MOCK}/__set?${q}`).then((r) => r.json());
const logs = () => fetch(`${MOCK}/__log`).then((r) => r.json());
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
const session = { access_token: jwt, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  const page = await ctx.newPage();
  const jsErrors = [], dialogs = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text() + (m.location().url || ''))) jsErrors.push(m.text()); });
  const text = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  async function visit(path, label) {
    const r = await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const t = await text();
    ok(r.status() === 200 && !/Application error|Internal Server Error|Unhandled Runtime/i.test(t), `${label}: terbuka (${r.status()})`, t.slice(0, 160));
    return t;
  }

  console.log('\n== Header keamanan & CSP ==');
  const anon = await fetch(BASE + '/masuk');
  const h = anon.headers;
  ok(/frame-ancestors 'none'/.test(h.get('content-security-policy') || ''), 'CSP: frame-ancestors none (anti-clickjacking)');
  ok(/object-src 'none'/.test(h.get('content-security-policy')) && /base-uri 'self'/.test(h.get('content-security-policy')), 'CSP: object-src none, base-uri self');
  ok(!/unsafe-inline/.test((h.get('content-security-policy').match(/script-src[^;]*/) || [''])[0]) && !/unsafe-eval/.test(h.get('content-security-policy')), 'CSP: script-src tanpa unsafe-inline/unsafe-eval');
  ok(/connect-src 'self' http:\/\/127\.0\.0\.1:54321/.test(h.get('content-security-policy')), 'CSP: koneksi hanya ke diri sendiri dan Supabase');
  const n1 = (h.get('content-security-policy').match(/nonce-([^']+)/) || [])[1];
  const n2 = ((await fetch(BASE + '/masuk')).headers.get('content-security-policy').match(/nonce-([^']+)/) || [])[1];
  ok(n1 && n2 && n1 !== n2, 'CSP: nonce berbeda di setiap request');
  ok(h.get('x-frame-options') === 'DENY' && h.get('x-content-type-options') === 'nosniff', 'X-Frame-Options DENY dan nosniff');
  ok(/strict-origin/.test(h.get('referrer-policy') || '') && /camera=\(self\)/.test(h.get('permissions-policy') || ''), 'Referrer-Policy dan Permissions-Policy terpasang');
  ok(!h.get('x-powered-by'), 'tidak membocorkan X-Powered-By');
  ok(/max-age=\d+/.test(h.get('strict-transport-security') || ''), 'HSTS terpasang');

  console.log('\n== Tanpa login ==');
  for (const p of ['/tim', '/pembelian', '/pembelian/baru', '/aktivitas', '/lainnya', '/api/export?periode=bulan']) {
    const r = await fetch(BASE + p, { redirect: 'manual' });
    const loc = r.headers.get('location') || '';
    ok((r.status === 307 || r.status === 308 || r.status === 302) && /\/masuk$/.test(loc), `${p}: dialihkan ke /masuk tanpa membocorkan isi (${r.status})`, loc);
  }
  const cb = await fetch(BASE + '/auth/callback?code=x&next=https://evil.example/phish', { redirect: 'manual' });
  ok(!/evil\.example/.test(cb.headers.get('location') || ''), 'auth/callback: tidak ada open redirect', cb.headers.get('location'));

  console.log('\n== Pemilik: tim, undangan, aktivitas ==');
  await set('role=owner&empty=0&sesi=1&multi=0&evil=0');
  let t = await visit('/lainnya', 'Lainnya');
  for (const x of ['Pembelian dan hutang pemasok', 'Tim dan undangan', 'Jejak aktivitas', 'Gabung ke usaha lain', 'Diskon maksimal untuk kasir']) ok(t.includes(x), `Lainnya memuat "${x}"`);
  t = await visit('/tim', 'Tim');
  ok(t.includes('Anggota (3)') && t.includes('budi@toko.id') && t.includes('sari@toko.id') && t.includes('(Anda)'), 'Tim: 3 anggota tampil, saya ditandai');
  ok(t.includes('Rina') && t.includes('Undangan aktif'), 'Tim: undangan tertunda tampil');
  ok(t.includes('Jadikan kasir') && t.includes('Jadikan admin'), 'Pemilik: bisa mengubah peran anggota');
  ok((await page.locator('text=Keluarkan').count()) === 2, 'Pemilik: bisa mengeluarkan admin dan kasir, bukan dirinya');
  await page.screenshot({ path: SP + '/s-tim.png' });
  await logs();
  await page.click('button:has-text("Undang anggota baru")');
  await page.waitForSelector('text=Peran');
  t = await text();
  ok(t.includes('Admin') && t.includes('Kasir bisa berjualan'), 'Undang: pemilik bisa memilih Admin atau Kasir');
  await page.fill('#ul', 'Dewi');
  await page.click('button:has-text("Buat kode undangan")');
  await page.waitForSelector('[data-testid=kode-undangan]');
  ok((await page.locator('[data-testid=kode-undangan]').innerText()) === 'AAAAA-BBBBB-CCCCC-DDDDD', 'Undang: kode tampil sekali');
  const wa = await page.locator('a:has-text("Kirim WhatsApp")').getAttribute('href');
  ok(/wa\.me/.test(wa) && decodeURIComponent(wa).includes('/gabung#AAAAA-BBBBB-CCCCC-DDDDD'), 'Undang: tautan WhatsApp memakai fragmen (#) agar kode tidak masuk log server');
  await page.screenshot({ path: SP + '/s-undang.png' });
  let l = await logs();
  ok(l.some((x) => x.rpc === 'create_invite' && x.args.p_role === 'kasir' && x.args.p_label === 'Dewi' && x.args.p_business), 'Undang: memanggil create_invite dengan peran dan nama', JSON.stringify(l));
  await page.click('button:has-text("Selesai")');
  await page.click('text=Jadikan admin');
  await page.waitForTimeout(500);
  l = await logs();
  ok(l.some((x) => x.rpc === 'set_member_role' && x.args.p_user === 'u-kasir' && x.args.p_role === 'admin'), 'Ubah peran: memanggil set_member_role', JSON.stringify(l));
  await page.click('text=Keluarkan >> nth=1');
  await page.waitForSelector('text=Keluarkan anggota?');
  await page.click('button:has-text("Keluarkan") >> nth=-1');
  await page.waitForTimeout(500);
  l = await logs();
  ok(l.some((x) => x.rpc === 'remove_member'), 'Keluarkan anggota: memanggil remove_member', JSON.stringify(l));

  t = await visit('/aktivitas', 'Aktivitas');
  ok(t.includes('Uang keluar dicatat') && t.includes('beli kantong') && t.includes('budi@toko.id'), 'Aktivitas: uang manual kasir tampil dengan nama pelakunya');
  ok(t.includes('harga Rp 2.500 → Rp 3.000'), 'Aktivitas: perubahan harga produk tampil');
  ok(t.includes('<img src=x onerror=alert(1)>'), 'XSS: payload dari database tampil sebagai teks biasa');
  ok((await page.locator('img[src="x"]').count()) === 0 && dialogs.length === 0, 'XSS: tidak ada elemen/dialog hasil injeksi');
  await page.screenshot({ path: SP + '/s-aktivitas.png' });

  // Simulasi XSS: HTML berisi <script> yang diparsing browser (parser-inserted) harus diblokir CSP
  const before = jsErrors.length;
  await page.evaluate(() => { window.__x = 0; document.open(); document.write('<script>window.__x = 1<\/script><img src=x onerror="window.__x = 2">'); document.close(); });
  await page.waitForTimeout(400);
  ok((await page.evaluate(() => window.__x)) === 0, 'CSP: <script> inline dan onerror hasil injeksi HTML TIDAK dieksekusi');
  const csp = jsErrors.splice(before).filter((e) => /Content Security Policy/i.test(e));
  ok(csp.length >= 1, 'CSP: pelanggaran dilaporkan browser (bukti pemblokiran)', JSON.stringify(csp));

  console.log('\n== Pembelian & hutang ==');
  t = await visit('/pembelian', 'Pembelian');
  ok(t.includes('Hutang ke pemasok') && t.includes('Rp 400.000') && t.includes('CV Maju Jaya') && t.includes('Lewat 3 hari'), 'Pembelian: total hutang 400.000 dan jatuh tempo terlambat tampil');
  ok(t.includes('Lunas') && t.includes('Tanpa pemasok'), 'Pembelian: pembelian lunas tampil');
  await page.screenshot({ path: SP + '/s-pembelian.png' });
  await logs();
  await page.click('text=Bayar hutang');
  await page.waitForSelector('#ph-jumlah');
  ok((await page.inputValue('#ph-jumlah')) === '400000', 'Bayar hutang: jumlah awal = sisa hutang');
  await page.fill('#ph-jumlah', '150000');
  await page.click('button:has-text("Bank")');
  await page.click('button:has-text("Catat pembayaran")');
  await page.waitForTimeout(500);
  l = await logs();
  ok(l.some((x) => x.rpc === 'pay_payable' && x.args.p_purchase === 'pb1' && x.args.p_amount === 150000 && x.args.p_account === 'bank'), 'Bayar hutang: memanggil pay_payable (jumlah, akun)', JSON.stringify(l));

  t = await visit('/pembelian/baru', 'Pembelian baru');
  await page.click('button:has-text("Simpan pembelian")');
  ok((await page.locator('p[role=alert]').innerText()).includes('minimal satu barang'), 'Form pembelian: barang kosong ditolak dengan pesan jelas');
  await page.selectOption('select[aria-label="Barang 1"]', { label: 'Gula 1 kg' });
  ok((await page.inputValue('input[aria-label="Harga beli 1"]')) !== '', 'Form pembelian: harga beli terisi dari modal terakhir');
  await page.fill('input[aria-label="Jumlah 1"]', '10'); await page.fill('input[aria-label="Harga beli 1"]', '15000');
  t = await text();
  ok(t.includes('Rp 150.000'), 'Form pembelian: total 150.000');
  await page.click('button:has-text("Hutang / bayar sebagian")');
  await page.click('button:has-text("Simpan pembelian")');
  ok((await page.locator('p[role=alert]').innerText()).includes('Pilih pemasok'), 'Form pembelian: hutang tanpa pemasok ditolak');
  await page.selectOption('#pemasok', 'sp1'); await page.fill('#dimuka', '50000');
  await logs();
  await page.click('button:has-text("Simpan pembelian")');
  await page.waitForURL('**/pembelian');
  l = await logs();
  const cp = l.find((x) => x.rpc === 'create_purchase');
  ok(cp && cp.args.p_paid === 50000 && cp.args.p_supplier === 'sp1' && cp.args.p_items.length === 1 && cp.args.p_items[0].qty === 10 && cp.args.p_items[0].cost === 15000 && /^[0-9a-f-]{36}$/.test(cp.args.p_id), 'Form pembelian: create_purchase dengan item, bayar di muka, dan kunci idempoten', JSON.stringify(cp));

  console.log('\n== Gabung dengan kode ==');
  await visit('/gabung', 'Gabung');
  await page.fill('#kode', 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ');
  await page.click('button:has-text("Gabung")');
  await page.waitForSelector('p[role=alert]');
  ok((await page.locator('p[role=alert]').innerText()).includes('Kode tidak valid'), 'Gabung: kode salah ditolak dengan pesan jelas');
  await page.goto(BASE + '/masuk', { waitUntil: 'networkidle' });
  await page.goto(BASE + '/gabung#AAAAA-BBBBB-CCCCC-DDDDD', { waitUntil: 'networkidle' });
  ok((await page.inputValue('#kode')) === 'AAAAA-BBBBB-CCCCC-DDDDD', 'Gabung: kode dari tautan terisi otomatis');
  ok(!page.url().includes('AAAAA'), 'Gabung: kode dihapus dari URL setelah dibaca');
  await page.click('button:has-text("Gabung")');
  await page.waitForURL(BASE + '/');

  console.log('\n== Banyak usaha & cookie palsu ==');
  await set('multi=1');
  t = await visit('/lainnya', 'Lainnya (2 usaha)');
  ok(t.includes('Pindah usaha') && t.includes('Warung Kedua') && t.includes('Aktif'), 'Pindah usaha: dua usaha tampil, satu aktif');
  await page.click('button:has-text("Pilih")');
  await page.waitForTimeout(800);
  const ck = (await ctx.cookies()).find((c) => c.name === 'aktif');
  ok(ck && ck.httpOnly && ck.sameSite === 'Lax', 'Cookie usaha aktif: httpOnly dan SameSite=Lax', JSON.stringify(ck));
  t = await visit('/lainnya', 'Lainnya (usaha kedua aktif)');
  ok(/Warung Kedua/.test(t) && /Kasir/.test(t) && !t.includes('Pengaturan usaha hanya bisa') === false, 'Pindah usaha: usaha kedua aktif dengan peran kasir');
  await ctx.addCookies([{ name: 'aktif', value: '99999999-9999-9999-9999-999999999999', url: BASE }]);
  t = await visit('/lainnya', 'Cookie palsu');
  ok(t.includes('Toko Berkah') && !t.includes('99999999'), 'Cookie usaha dipalsukan: diabaikan, kembali ke usaha milik sendiri');
  await ctx.addCookies([{ name: 'aktif', value: encodeURIComponent("'; drop table--"), url: BASE }]);
  t = await visit('/lainnya', 'Cookie rusak');
  ok(t.includes('Toko Berkah'), 'Cookie berisi injeksi: diabaikan');
  await ctx.clearCookies({ name: 'aktif' });
  await set('multi=0');

  console.log('\n== Admin ==');
  await set('role=admin');
  t = await visit('/tim', 'Tim (admin)');
  ok(!t.includes('Jadikan admin') && !t.includes('Jadikan kasir'), 'Admin: tidak bisa mengubah peran');
  ok((await page.locator('text=Keluarkan').count()) === 1, 'Admin: hanya bisa mengeluarkan kasir (1 tombol)');
  await page.click('button:has-text("Undang anggota baru")');
  await page.waitForSelector('text=Peran');
  ok(!(await page.locator('button[aria-pressed]:has-text("Admin")').count()), 'Admin: opsi undang Admin tidak tersedia');
  t = await visit('/lainnya', 'Lainnya (admin)');
  ok(t.includes('Pengaturan usaha hanya bisa diubah oleh pemilik'), 'Admin: pengaturan usaha hanya untuk pemilik');

  console.log('\n== Kasir ==');
  await set('role=kasir');
  for (const p of ['/tim', '/pembelian', '/pembelian/baru', '/aktivitas']) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    ok(new URL(page.url()).pathname === '/lainnya', `Kasir: ${p} dialihkan ke /lainnya`, page.url());
  }
  t = await visit('/lainnya', 'Lainnya (kasir)');
  ok(!t.includes('Tim dan undangan') && !t.includes('Jejak aktivitas') && !t.includes('Pembelian dan hutang') && !t.includes('Ekspor data'), 'Kasir: menu tim/aktivitas/pembelian/ekspor tidak tampil');
  ok(t.includes('Gabung ke usaha lain'), 'Kasir: tetap bisa menerima undangan usaha lain');
  t = await visit('/', 'Beranda (kasir)');
  ok(!t.includes('Laba perkiraan'), 'Kasir: laba tidak tampil di beranda');
  const ex = await fetch(BASE + '/api/export?periode=bulan', { headers: { cookie: `sb-127-auth-token=base64-${b64(session)}` } });
  ok(ex.status === 403, `Kasir: ekspor ditolak 403 (${ex.status})`);

  console.log('\n== Ekspor Excel (pemilik) ==');
  await set('role=owner&evil=1');
  const exp = await fetch(BASE + '/api/export?periode=bulan', { headers: { cookie: `sb-127-auth-token=base64-${b64(session)}` } });
  ok(exp.status === 200 && /spreadsheetml/.test(exp.headers.get('content-type')), 'Ekspor: pemilik mendapat berkas xlsx', exp.status);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(await exp.arrayBuffer()));
  ok(['Ringkasan', 'Penjualan', 'Per produk', 'Stok'].every((n) => wb.getWorksheet(n)), 'Ekspor: 4 sheet lengkap');
  const sp = wb.getWorksheet('Penjualan');
  ok(Number(sp.getCell('J2').value) > 0, 'Ekspor: modal per nota terisi lewat fungsi khusus (sale_costs)', JSON.stringify(sp.getCell('J2').value));
  const st = wb.getWorksheet('Stok'); let evilCell = null;
  st.eachRow((row) => { const v = row.getCell(1).value; if (typeof v === 'string' && v.includes('HYPERLINK')) evilCell = row.getCell(1); });
  ok(evilCell && typeof evilCell.value === 'string' && evilCell.type === ExcelJS.ValueType.String, 'Ekspor: nama berawalan "=" tersimpan sebagai teks, bukan rumus (anti formula injection)', evilCell && JSON.stringify(evilCell.value));
  await set('evil=0');

  console.log('\n== Lupa sandi & ganti sandi ==');
  const anonCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(BASE + '/masuk', { waitUntil: 'networkidle' });
  ok((await anonPage.locator('a:has-text("Lupa kata sandi?")').getAttribute('href')) === '/lupa', 'Masuk: ada tautan "Lupa kata sandi?"');
  await anonPage.goto(BASE + '/masuk?galat=tautan', { waitUntil: 'networkidle' });
  ok((await anonPage.locator('body').innerText()).includes('Tautan dari email sudah kedaluwarsa'), 'Masuk: pesan jelas bila tautan email kedaluwarsa');
  await logs();
  await anonPage.goto(BASE + '/lupa', { waitUntil: 'networkidle' });
  ok(anonPage.url().endsWith('/lupa'), 'Lupa sandi: bisa dibuka tanpa login');
  await anonPage.fill('#email', 'siapa-saja@contoh.id');
  await anonPage.click('button:has-text("Kirim tautan")');
  await anonPage.waitForSelector('[role=status]');
  const msg1 = await anonPage.locator('[role=status]').innerText();
  ok(/Jika .* terdaftar/.test(msg1), 'Lupa sandi: pesan netral ("Jika ... terdaftar"), tidak membocorkan apakah email ada');
  l = await logs();
  const rc = l.find((x) => x.auth === 'recover');
  ok(rc && decodeURIComponent(rc.query.redirect_to || '').endsWith('/auth/callback?next=/sandi-baru?pulih=1'), 'Lupa sandi: tautan email mengarah ke callback dengan tujuan sandi baru', JSON.stringify(rc));
  for (const bad of ['https://evil.example/x', '//evil.example', '/api/export?periode=bulan', 'javascript:alert(1)', '/sandi-baru']) {
    const r = await fetch(BASE + '/auth/callback?code=palsu&next=' + encodeURIComponent(bad), { redirect: 'manual' });
    const loc = r.headers.get('location') || '';
    ok(!/evil\.example|javascript:|api\/export/.test(loc) && /^http:\/\/(localhost|127\.0\.0\.1):3100\/masuk/.test(loc), `Callback: next="${bad}" tidak bisa dipakai untuk mengalihkan (${loc.replace(/^http:\/\/[^/]+/, '')})`);
  }
  const sb = await fetch(BASE + '/sandi-baru', { redirect: 'manual' });
  ok(sb.status === 307 && /\/masuk$/.test(sb.headers.get('location') || ''), '/sandi-baru tanpa login: dialihkan ke /masuk');
  await anonCtx.close();

  await set('role=owner');
  await page.goto(BASE + '/lainnya', { waitUntil: 'networkidle' });
  ok((await text()).includes('Ganti kata sandi'), 'Lainnya: ada menu Ganti kata sandi');
  await page.goto(BASE + '/sandi-baru', { waitUntil: 'networkidle' });
  ok((await page.locator('#lama').count()) === 1, 'Ganti sandi: meminta kata sandi saat ini');
  const kirimSandi = async (lama, baru, ulang) => { if (lama !== null) await page.fill('#lama', lama); await page.fill('#baru', baru); await page.fill('#ulang', ulang); await page.click('button:has-text("Simpan kata sandi baru")'); await page.waitForTimeout(400); };
  for (const [baru, harap, label] of [['pendek1', 'minimal 10', 'terlalu pendek'], ['hurufsajahurufsaja', 'huruf dan angka', 'tanpa angka'], ['1234567890123', 'huruf dan angka', 'tanpa huruf'], ['password12345', 'terlalu mudah', 'sandi umum']]) {
    await page.goto(BASE + '/sandi-baru', { waitUntil: 'networkidle' });
    await kirimSandi('SandiLama123', baru, baru);
    ok((await page.locator('p[role=alert]').innerText()).includes(harap), `Ganti sandi: ${label} ditolak`);
  }
  await page.goto(BASE + '/sandi-baru', { waitUntil: 'networkidle' });
  await kirimSandi('SandiLama123', 'SandiBaru2026x', 'SandiBaru2026y');
  ok((await page.locator('p[role=alert]').innerText()).includes('tidak sama'), 'Ganti sandi: pengulangan berbeda ditolak');
  await logs();
  await page.goto(BASE + '/sandi-baru', { waitUntil: 'networkidle' });
  await kirimSandi('SalahSalah999', 'SandiBaru2026x', 'SandiBaru2026x');
  ok((await page.locator('p[role=alert]').innerText()).includes('saat ini salah'), 'Ganti sandi: sandi saat ini salah ditolak');
  l = await logs();
  ok(!l.some((x) => x.auth === 'updateUser'), 'Ganti sandi: sandi TIDAK diubah bila sandi lama salah');
  await page.goto(BASE + '/sandi-baru', { waitUntil: 'networkidle' });
  await kirimSandi('SandiLama123', 'SandiBaru2026x', 'SandiBaru2026x');
  await page.waitForSelector('[role=status]');
  l = await logs();
  ok(l.some((x) => x.auth === 'updateUser' && x.passwordLength === 14), 'Ganti sandi: berhasil memanggil updateUser');
  ok(l.some((x) => x.auth === 'logout' && x.scope === 'others'), 'Ganti sandi: perangkat lain dikeluarkan (signOut scope=others)');
  await page.goto(BASE + '/sandi-baru?pulih=1', { waitUntil: 'networkidle' });
  ok((await page.locator('#lama').count()) === 0 && (await text()).includes('Buat kata sandi baru'), 'Pemulihan: tidak meminta sandi lama');
  await logs();
  await kirimSandi(null, 'SandiBaru2026x', 'SandiBaru2026x');
  await page.waitForSelector('[role=status]');
  l = await logs();
  ok(l.some((x) => x.auth === 'updateUser') && !l.some((x) => x.auth === 'password-grant'), 'Pemulihan: sandi diganti tanpa verifikasi sandi lama');
  await page.screenshot({ path: SP + '/s-sandi.png' });

  console.log('\n== Halaman diperiksa mata (tangkapan layar) ==');
  await set('role=owner');
  await page.goto(BASE + '/pembelian/baru', { waitUntil: 'networkidle' });
  await page.screenshot({ path: SP + '/s-pembelian-baru.png' });
  await page.goto(BASE + '/gabung', { waitUntil: 'networkidle' });
  await page.screenshot({ path: SP + '/s-gabung.png' });

  ok(dialogs.length === 0, 'Tidak ada dialog alert()/confirm() yang muncul sepanjang pengujian', JSON.stringify(dialogs));
  console.log('\nError JS di browser:', jsErrors.length ? jsErrors : 'tidak ada');
  console.log(`\n${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail || jsErrors.length ? 1 : 0);
})().catch((e) => { console.error('SKRIP ERROR', e); process.exit(2); });
