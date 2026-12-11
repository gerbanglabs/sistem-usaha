import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// Hanya tujuan di daftar ini yang diizinkan. Nilai lain dari URL diabaikan (anti open redirect).
const TUJUAN: Record<string, string> = {
  '/': '/',
  '/sandi-baru?pulih=1': '/sandi-baru?pulih=1',
};

// Tujuan tautan di email (konfirmasi daftar, pemulihan sandi): tukar kode dengan sesi, lalu lanjut.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tujuan = TUJUAN[searchParams.get('next') ?? '/'] ?? '/';
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${tujuan}`);
  }
  return NextResponse.redirect(`${origin}/masuk?galat=tautan`);
}
