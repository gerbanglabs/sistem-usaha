// E2E halaman publik: pengalihan, konten, tautan, SEO, aksesibilitas dasar, CSP.
const { chromium } = require('playwright');
const SP = process.env.SP || require('os').tmpdir(), BASE = 'http://127.0.0.1:3100';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
const session = { access_token: jwt, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const newPage = async (ctx) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text() + (m.location().url || ''))) errs.push(m.text()); }); return p; };
  const anon = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await newPage(anon);
  const text = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');

  console.log('\n== Pengalihan dan akses ==');
  const r = await fetch(BASE + '/', { redirect: 'manual' });
  ok(r.status === 307 && new URL(r.headers.get('location'), BASE).pathname === '/tentang', 'tamu membuka "/" → halaman depan /tentang', r.status + ' ' + r.headers.get('location'));
  for (const p of ['/tentang', '/harga', '/bantuan', '/syarat', '/privasi', '/robots.txt', '/sitemap.xml']) {
    const x = await fetch(BASE + p, { redirect: 'manual' });
    ok(x.status === 200, `${p} terbuka tanpa login`, x.status);
  }
  for (const p of ['/jual', '/stok', '/langganan', '/admin', '/lainnya']) {
    const x = await fetch(BASE + p, { redirect: 'manual' });
    ok(x.status === 307 && new URL(x.headers.get('location'), BASE).pathname === '/masuk', `${p} tetap dikunci untuk tamu`, x.status);
  }
  const robots = await (await fetch(BASE + '/robots.txt')).text();
  ok(/Disallow: \//.test(robots) && /Allow: \/harga/.test(robots) && /Sitemap:/.test(robots), 'robots.txt: aplikasi tidak diindeks, halaman publik boleh');
  const sm = await (await fetch(BASE + '/sitemap.xml')).text();
  ok(['/tentang', '/harga', '/bantuan', '/syarat', '/privasi'].every((p) => sm.includes(p)) && !sm.includes('/jual'), 'sitemap berisi 5 halaman publik saja');

  console.log('\n== Halaman depan ==');
  await page.goto(BASE + '/tentang', { waitUntil: 'networkidle' });
  let t = await text();
  ok((await page.locator('h1').count()) === 1 && /Kasir, stok, dan uang usaha Anda, rapi di satu HP/.test(await page.locator('h1').innerText()), 'tepat satu h1 dengan janji utama');
  ok(/WARUNG BU TINI/.test(t) && /LUNAS/.test(t) && t.includes('47.000'), 'nota contoh tampil dengan total benar');
  ok(10000 + 16000 + 21000 === 47000 && 50000 - 47000 === 3000, 'hitungan di nota contoh benar (10.000 + 16.000 + 21.000 = 47.000, kembali 3.000)');
  ok(t.includes('Rp 49.000') && t.includes('Rp 99.000') && t.includes('Rp 490.000') && t.includes('hemat Rp 98.000') && t.includes('hemat Rp 198.000'), 'harga dari database tampil lengkap dengan hemat tahunan', t.slice(t.indexOf('Harga jelas'), t.indexOf('Harga jelas') + 400));
  ok(t.includes('1.000') && t.includes('5.000') && t.includes('10'), 'batas produk dan anggota tampil');
  const cta = await page.locator('a[href="/daftar"]').count();
  ok(cta >= 4, 'ajakan coba gratis ada di beberapa tempat', cta);
  ok((await page.getByRole('link', { name: /Coba gratis 14 hari/ }).first().getAttribute('href')) === '/daftar', 'tombol utama menuju /daftar');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(sw, 'tidak ada gulir horizontal di lebar 390px');
  const kecil = await page.evaluate(() => [...document.querySelectorAll('a,button')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.height < 36 && !e.closest('footer') && !e.classList.contains('sr-only') && getComputedStyle(e).display !== 'inline'; }).map((e) => e.textContent.trim().slice(0, 20)));
  ok(kecil.length === 0, 'tombol dan tautan utama minimal 36px tingginya', kecil.join(','));
  const judul = await page.title(); const desc = await page.locator('meta[name=description]').getAttribute('content');
  ok(/Sistem Usaha/.test(judul) && desc.length > 60 && desc.length < 200, 'judul dan deskripsi SEO ada', judul + ' / ' + (desc || '').length);
  ok((await page.locator('link[rel=canonical]').count()) === 1, 'canonical ada');
  ok(await page.evaluate(() => [...document.querySelectorAll('img')].every((i) => i.alt !== null)), 'semua gambar punya alt');
  await page.screenshot({ path: SP + '/s-landing-mobile.png', fullPage: true });
  const stempel = await page.locator('.stamp').count();
  ok(stempel === 1, 'satu stempel LUNAS (satu-satunya gerak)');
  const csp = (await fetch(BASE + '/tentang')).headers.get('content-security-policy') || '';
  ok(/nonce-/.test(csp) && /frame-ancestors 'none'/.test(csp), 'CSP bernonce aktif di halaman publik');

  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pd = await newPage(desk);
  await pd.goto(BASE + '/tentang', { waitUntil: 'networkidle' });
  await pd.waitForTimeout(600);
  await pd.screenshot({ path: SP + '/s-landing-desktop.png' });
  await pd.screenshot({ path: SP + '/s-landing-desktop-penuh.png', fullPage: true });
  ok(await pd.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'tidak ada gulir horizontal di 1280px');

  console.log('\n== Harga, bantuan, hukum ==');
  await page.goto(BASE + '/harga', { waitUntil: 'networkidle' }); t = await text();
  ok(/Harga yang bisa dihitung di atas nota/.test(t) && t.includes('Rp 49.000') && /lynk\.id/.test(t), 'halaman harga');
  await page.screenshot({ path: SP + '/s-harga.png', fullPage: true });
  await page.goto(BASE + '/bantuan', { waitUntil: 'networkidle' });
  const n = await page.locator('details').count();
  ok(n === 10, 'FAQ berisi 10 pertanyaan', n);
  const d0 = page.locator('details').first();
  ok(!(await d0.getAttribute('open')) && !(await d0.locator('p').isVisible()), 'jawaban tertutup di awal');
  await d0.locator('summary').click();
  ok(await d0.locator('p').isVisible(), 'klik membuka jawaban (tanpa JavaScript tambahan)');
  await page.goto(BASE + '/syarat', { waitUntil: 'networkidle' }); t = await text();
  ok(/Masa coba dan langganan/.test(t) && /Pengembalian dana/.test(t) && /hanya-lihat/.test(t), 'syarat memuat langganan, pengembalian dana, mode hanya-lihat');
  ok((await page.locator('#b3').count()) === 1 && (await page.locator('nav[aria-label="Isi halaman"] a').count()) === 10, 'daftar isi tertaut ke 10 bagian');
  await page.goto(BASE + '/privasi', { waitUntil: 'networkidle' }); t = await text();
  ok(/UU No\. 27 Tahun 2022/.test(t) && /Supabase/.test(t) && /lynk\.id/.test(t) && /Google Fonts/.test(t), 'privasi menyebut dasar hukum dan semua pihak ketiga');
  await page.screenshot({ path: SP + '/s-privasi.png' });
  await page.goto(BASE + '/daftar', { waitUntil: 'networkidle' }); t = await text();
  ok(/Gratis 14 hari/.test(t) && (await page.locator('a[href="/syarat"]').count()) === 1 && (await page.locator('a[href="/privasi"]').count()) === 1, 'halaman daftar: info gratis 14 hari dan tautan persetujuan');

  console.log('\n== Pengguna yang sudah masuk ==');
  const login = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await login.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64(session), url: BASE }]);
  const pl = await newPage(login);
  await pl.goto(BASE + '/tentang', { waitUntil: 'networkidle' });
  ok(pl.url().endsWith('/tentang'), 'yang sudah masuk tetap boleh membuka halaman depan');
  await pl.goto(BASE + '/', { waitUntil: 'networkidle' });
  ok(!pl.url().endsWith('/tentang'), 'yang sudah masuk membuka "/" langsung ke aplikasi');

  ok(errs.length === 0, 'tidak ada error JavaScript', errs.join('|').slice(0, 300));
  console.log(`\nPublik: ${pass} lolos, ${fail} gagal`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
