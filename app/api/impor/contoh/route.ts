import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Silakan masuk dulu' }, { status: 401 });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Produk');
  ws.columns = [
    { header: 'Nama', key: 'a', width: 28 }, { header: 'Harga jual', key: 'b', width: 14 }, { header: 'Harga modal', key: 'c', width: 14 },
    { header: 'Satuan', key: 'd', width: 10 }, { header: 'Stok', key: 'e', width: 10 }, { header: 'Stok minimum', key: 'f', width: 14 },
    { header: 'Barcode', key: 'g', width: 18 }, { header: 'Kategori', key: 'h', width: 16 },
  ];
  ws.addRows([
    ['Kopi sachet', 2500, 1800, 'pcs', 120, 20, '8991234500011', 'Minuman'],
    ['Mi instan', 3500, 2800, 'pcs', 80, 10, '', 'Makanan'],
    ['Jasa antar', 5000, '', '', '', '', '', 'Jasa'],
  ]);
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F46C8' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.getColumn('g').numFmt = '@';

  const p = wb.addWorksheet('Petunjuk');
  p.getColumn(1).width = 90;
  [
    'Hapus 3 baris contoh, lalu isi produk Anda mulai dari baris 2.',
    'Wajib: Nama dan Harga jual. Kolom lain boleh kosong.',
    'Stok diisi = barang memakai stok. Stok kosong = ikut pengaturan jenis usaha Anda (jasa tidak perlu stok).',
    'Barcode yang sudah dipakai produk lain dilewati, produk lainnya tetap masuk.',
    'Kategori yang belum ada dibuat otomatis. Maksimal 2.000 produk dan 1 MB per berkas.',
    'Mengimpor berkas yang sama dua kali akan membuat produk ganda (kecuali barcode). Cek di pratinjau sebelum mengimpor.',
  ].forEach((t) => p.addRow([t]));

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="contoh-impor-produk.xlsx"',
      'Cache-Control': 'no-store',
    },
  });
}
