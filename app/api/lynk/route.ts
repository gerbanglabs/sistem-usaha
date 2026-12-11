import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { ekstrak } from '@/lib/lynk';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAKS = 16 * 1024;
const sama = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Webhook pembayaran lynk.id. Dijaga token rahasia (LYNK_WEBHOOK_TOKEN) di query `?token=` atau header
 * `x-webhook-token` / `Authorization: Bearer`. Token yang sama diperiksa ulang oleh database (hash di platform_settings).
 * Hanya menjawab 200 bila pembayaran tercatat (otomatis aktif, antrean manual, atau diabaikan); 5xx agar lynk mengulang.
 */
export async function POST(request: NextRequest) {
  const token = process.env.LYNK_WEBHOOK_TOKEN ?? '';
  if (token.length < 24) return NextResponse.json({ error: 'Webhook belum diatur' }, { status: 503 }); // gagal tertutup
  const dikirim = request.nextUrl.searchParams.get('token')
    ?? request.headers.get('x-webhook-token')
    ?? (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!dikirim || !sama(dikirim, token)) return NextResponse.json({ error: 'Tidak diizinkan' }, { status: 401 });

  const len = Number(request.headers.get('content-length') ?? 0);
  if (len > MAKS) return NextResponse.json({ error: 'Terlalu besar' }, { status: 413 });
  const mentah = await request.text();
  if (mentah.length > MAKS) return NextResponse.json({ error: 'Terlalu besar' }, { status: 413 });

  let payload: unknown;
  try {
    payload = (request.headers.get('content-type') ?? '').includes('application/x-www-form-urlencoded')
      ? Object.fromEntries(new URLSearchParams(mentah))
      : JSON.parse(mentah);
  } catch {
    return NextResponse.json({ error: 'Format tidak dikenal' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object') return NextResponse.json({ error: 'Format tidak dikenal' }, { status: 400 });

  const e = ekstrak(payload);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.json({ error: 'Server belum siap' }, { status: 503 });

  const res = await fetch(`${url}/rest/v1/rpc/lynk_payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` },
    body: JSON.stringify({ p_secret: token, p_ref: e.ref || null, p_email: e.email, p_amount: e.jumlah ?? 0, p_status: e.status, p_raw: payload }),
    cache: 'no-store',
  }).catch(() => null);
  if (!res) return NextResponse.json({ error: 'Gagal menghubungi database' }, { status: 502 });
  if (res.status === 401 || res.status === 403 || res.status === 404) return NextResponse.json({ error: 'Tidak diizinkan' }, { status: 401 });
  if (!res.ok) return NextResponse.json({ error: 'Gagal memproses' }, { status: 502 });
  const hasil = (await res.json().catch(() => ({}))) as { status?: string };
  return NextResponse.json({ ok: true, status: hasil.status ?? 'diterima' });
}

// Lynk atau pengguna yang membuka tautan ini lewat browser tidak boleh melihat apa pun
export async function GET() {
  return NextResponse.json({ ok: true });
}
