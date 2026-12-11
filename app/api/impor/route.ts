import { NextResponse, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { COOKIE_USAHA } from '@/lib/session';
import { MAKS_BARIS, MAKS_UKURAN, bacaTabel, parseCsv, periksaZip } from '@/lib/impor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const gagal = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Membaca berkas untuk pratinjau. Tidak menyimpan apa pun; penyimpanan lewat fungsi database import_products. */
export async function POST(request: NextRequest) {
  // Pertahanan lapis kedua terhadap kiriman dari situs lain (cookie sudah SameSite=Lax)
  // Origin dibandingkan dengan Host yang dipakai browser (cocok di belakang proxy maupun lokal).
  let asal = '';
  try { asal = new URL(request.headers.get('origin') ?? '').host; } catch { /* tanpa Origin */ }
  if (!asal || asal !== request.headers.get('host')) return gagal('Permintaan ditolak', 403);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return gagal('Silakan masuk dulu', 401);

  const { data: ms } = await supabase.from('members').select('role, business_id').eq('user_id', user.id).order('created_at');
  const dipilih = (await cookies()).get(COOKIE_USAHA)?.value;
  const m = (ms ?? []).find((x) => x.business_id === dipilih) ?? (ms ?? [])[0];
  if (!m) return gagal('Usaha tidak ditemukan', 404);
  if (m.role !== 'owner' && m.role !== 'admin') return gagal('Impor hanya untuk pemilik dan admin', 403);

  const len = Number(request.headers.get('content-length') ?? 0);
  if (len > MAKS_UKURAN + 64 * 1024) return gagal('Berkas lebih dari 1 MB', 413);

  let file: File | null = null;
  try {
    const f = (await request.formData()).get('berkas');
    file = f instanceof File ? f : null;
  } catch {
    return gagal('Berkas tidak terbaca');
  }
  if (!file || file.size === 0) return gagal('Pilih berkas dulu');
  if (file.size > MAKS_UKURAN) return gagal('Berkas lebih dari 1 MB', 413);

  const buf = new Uint8Array(await file.arrayBuffer());
  const nama = file.name.toLowerCase();
  try {
    let tabel: string[][];
    if (nama.endsWith('.xlsx')) {
      periksaZip(buf);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as unknown as ArrayBuffer);
      const ws = wb.worksheets[0];
      if (!ws) return gagal('Berkas Excel tidak punya lembar');
      if (ws.rowCount > MAKS_BARIS + 50) return gagal(`Terlalu banyak baris. Maksimal ${MAKS_BARIS} produk per berkas.`);
      tabel = [];
      ws.eachRow({ includeEmpty: false }, (row) => {
        const r: string[] = [];
        for (let c = 1; c <= Math.min(ws.columnCount, 30); c++) {
          const cell = row.getCell(c);
          // angka dibaca sebagai angka (bukan teks berformat), rumus memakai hasilnya
          const v = cell.value;
          r.push(typeof v === 'number' ? String(v) : cell.text ?? '');
        }
        tabel.push(r);
      });
    } else if (nama.endsWith('.csv') || nama.endsWith('.txt')) {
      tabel = parseCsv(new TextDecoder('utf-8', { fatal: false }).decode(buf));
    } else {
      return gagal('Gunakan berkas .xlsx atau .csv');
    }
    const { baris, kolomTidakDikenal } = bacaTabel(tabel);
    return NextResponse.json({ baris, kolomTidakDikenal });
  } catch (e) {
    const pesan = e instanceof Error && /^(Berkas|Kolom|Terlalu|Isi)/.test(e.message) ? e.message : 'Berkas tidak bisa dibaca. Pastikan formatnya .xlsx atau .csv yang benar.';
    return gagal(pesan);
  }
}
