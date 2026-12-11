/* Service worker Sistem Usaha.
 * Yang disimpan: aset statis berhash (/_next/static), ikon, dan HTML halaman "/" serta "/jual" (agar kasir bisa dibuka offline).
 * Yang TIDAK pernah disimpan atau dicegat: /api, /auth, permintaan non-GET, domain lain (Supabase), halaman lain, dan respons redirect.
 * Salinan halaman dibersihkan saat pengguna keluar atau berganti akun. */
const VERSI = 'v1';
const STATIS = 'statis-' + VERSI;
const HALAMAN = 'halaman-' + VERSI;
const HALAMAN_BOLEH = ['/', '/jual'];
const BATAS_TUNGGU = 3500;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(STATIS).then((c) => c.add('/offline')).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== STATIS && k !== HALAMAN) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'bersihkan') e.waitUntil(caches.delete(HALAMAN));
  if (e.data === 'hangatkan') e.waitUntil(hangatkan());
});

async function simpanHalaman(path, res) {
  // Hanya respons sukses langsung (bukan hasil redirect ke /masuk) yang disimpan.
  if (res.ok && !res.redirected && res.type === 'basic') {
    const c = await caches.open(HALAMAN);
    await c.put(path, res.clone());
  }
}

async function hangatkan() {
  for (const p of HALAMAN_BOLEH) {
    try { const res = await fetch(p, { credentials: 'same-origin' }); await simpanHalaman(p, res); } catch { /* offline: abaikan */ }
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return;
  if (url.pathname === '/sw.js') return;

  if (url.pathname.startsWith('/_next/static/') || /^\/(icon-|apple-touch-icon)[^/]*\.png$/.test(url.pathname)) {
    event.respondWith(caches.open(STATIS).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (req.mode === 'navigate') event.respondWith(navigasi(req, url));
});

async function navigasi(req, url) {
  const boleh = HALAMAN_BOLEH.includes(url.pathname) && !url.search;
  const jaringan = fetch(req).then(async (res) => { if (boleh) await simpanHalaman(url.pathname, res); return res; });
  jaringan.catch(() => {});
  try {
    if (!boleh) return await jaringan;
    const c = await caches.open(HALAMAN);
    if (!(await c.match(url.pathname))) return await jaringan;
    // Ada salinan: jaringan lambat (>3,5 detik) tidak boleh menahan kasir
    return await Promise.race([jaringan, new Promise((_, tolak) => setTimeout(tolak, BATAS_TUNGGU))]);
  } catch {
    const c = await caches.open(HALAMAN);
    const salinan = (await c.match(url.pathname)) || (await c.match('/jual'));
    if (salinan) return salinan;
    const off = await caches.match('/offline');
    if (off) return off;
    return new Response('Tidak ada koneksi internet.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
}
