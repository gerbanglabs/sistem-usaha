import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Next.js 16: file ini menggantikan middleware.ts
// Tugas: (1) menyegarkan sesi login dan mengarahkan pengguna yang belum masuk ke /masuk,
//        (2) memasang Content-Security-Policy dengan nonce baru di setiap request.
const HALAMAN_AUTH = ['/masuk', '/daftar', '/lupa'];
// Halaman yang boleh dibuka siapa saja, termasuk yang sudah masuk (penjualan aplikasi, syarat, kebijakan)
const HALAMAN_PUBLIK = ['/offline', '/tentang', '/harga', '/bantuan', '/syarat', '/privasi'];

function buatCsp(nonce: string, supabaseUrl: string, https: boolean) {
  const dev = process.env.NODE_ENV === 'development';
  const origin = new URL(supabaseUrl).origin;
  const ws = origin.replace(/^http/, 'ws');
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
    "style-src-attr 'unsafe-inline'", // atribut style="" dari React; tidak membuka eksekusi skrip
    "img-src 'self' blob: data:",
    "font-src 'self' https://fonts.gstatic.com",
    `connect-src 'self' ${origin} ${ws}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return new NextResponse(
      'Konfigurasi Supabase belum diisi. Salin .env.example menjadi .env.local lalu isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY.',
      { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } },
    );
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = buatCsp(nonce, url, request.nextUrl.protocol === 'https:');
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const lanjut = () => {
    const r = NextResponse.next({ request: { headers: requestHeaders } });
    r.headers.set('Content-Security-Policy', csp);
    return r;
  };

  let response = lanjut();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set('cookie', request.headers.get('cookie') ?? '');
        response = lanjut();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  if (path.startsWith('/auth/')) return response; // tujuan tautan konfirmasi email
  const halamanAuth = HALAMAN_AUTH.includes(path);
  // /menu/<kode> = menu QR untuk pelanggan (tanpa akun). Hanya membaca lewat fungsi publik di database.
  const umum = halamanAuth || HALAMAN_PUBLIK.includes(path) || /^\/menu\/[a-z0-9]{6,24}$/.test(path);

  const redirectTo = (pathname: string) => {
    const target = request.nextUrl.clone();
    target.pathname = pathname;
    target.search = '';
    const r = NextResponse.redirect(target);
    r.headers.set('Content-Security-Policy', csp);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!user && path === '/') return redirectTo('/tentang');
  if (!user && !umum) return redirectTo('/masuk');
  if (user && halamanAuth) return redirectTo('/');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|sw.js|api/lynk|icon-.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
