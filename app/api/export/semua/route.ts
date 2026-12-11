import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { COOKIE_USAHA } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAGE = 1000;
const MAKS = 50000;
type Baris = Record<string, unknown>;
type Hasil = PromiseLike<{ data: unknown[] | null; error: unknown }>;

async function semua(build: (a: number, b: number) => Hasil): Promise<Baris[]> {
  const out: Baris[] = [];
  for (let a = 0; a < MAKS; a += PAGE) {
    const { data, error } = await build(a, a + PAGE - 1);
    if (error) throw new Error('gagal');
    out.push(...((data ?? []) as Baris[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

// Teks yang berawalan = + - @ dibaca Excel sebagai rumus; beri apostrof agar tetap teks
const aman = (v: unknown): ExcelJS.CellValue => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
};

function lembar(wb: ExcelJS.Workbook, nama: string, kolom: [string, string][], rows: Baris[]) {
  const ws = wb.addWorksheet(nama);
  ws.columns = kolom.map(([h, k]) => ({ header: h, key: k, width: Math.max(12, h.length + 4) }));
  const r = ws.getRow(1);
  r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F46C8' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  for (const x of rows) ws.addRow(Object.fromEntries(kolom.map(([, k]) => [k, aman(x[k])])));
}

/** Cadangan lengkap seluruh data usaha, hanya untuk pemilik. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Silakan masuk dulu' }, { status: 401 });

  const { data: ms } = await supabase.from('members').select('role, businesses(id, name)').eq('user_id', user.id).order('created_at');
  const list = (ms ?? []).filter((x) => x.businesses);
  const dipilih = (await cookies()).get(COOKIE_USAHA)?.value;
  const m = list.find((x) => (x.businesses as unknown as { id: string }).id === dipilih) ?? list[0];
  const biz = (m?.businesses ?? null) as unknown as { id: string; name: string } | null;
  if (!m || !biz) return NextResponse.json({ error: 'Usaha tidak ditemukan' }, { status: 404 });
  if (m.role !== 'owner') return NextResponse.json({ error: 'Cadangan lengkap hanya untuk pemilik' }, { status: 403 });

  try {
    const dari = '2000-01-01T00:00:00Z', sampai = new Date(Date.now() + 86400000).toISOString();
    const [prods, biaya, sales, items, pel, kas, stok, retur] = await Promise.all([
      semua((a, b) => supabase.from('products').select('id, name, barcode, unit, price, stock, min_stock, track_stock, active, categories(name)').eq('business_id', biz.id).order('name').range(a, b) as unknown as Hasil),
      semua((a, b) => supabase.rpc('product_costs', { p_business: biz.id }).range(a, b) as unknown as Hasil),
      semua((a, b) => supabase.from('sales').select('number, created_at, method, status, subtotal, discount, total, paid, cancel_reason, due_date, customers(name)').eq('business_id', biz.id).order('created_at').range(a, b) as unknown as Hasil),
      semua((a, b) => supabase.rpc('export_items', { p_business: biz.id, p_from: dari, p_to: sampai }).range(a, b) as unknown as Hasil),
      semua((a, b) => supabase.from('customers').select('*').eq('business_id', biz.id).order('name').range(a, b) as unknown as Hasil),
      semua((a, b) => supabase.from('cash_entries').select('created_at, kind, account, category, amount, note, source').eq('business_id', biz.id).order('created_at').range(a, b) as unknown as Hasil),
      semua((a, b) => supabase.from('stock_movements').select('created_at, kind, qty, balance_after, note, products(name)').eq('business_id', biz.id).order('created_at').range(a, b) as unknown as Hasil),
      semua((a, b) => supabase.from('sale_returns').select('created_at, reason, refund, total_before, total_after, items, sales(number)').eq('business_id', biz.id).order('created_at').range(a, b) as unknown as Hasil),
    ]);
    const modal = new Map(biaya.map((c) => [String(c.id), c.cost]));
    const rata = (rows: Baris[], peta: Record<string, (r: Baris) => unknown>) =>
      rows.map((r) => ({ ...r, ...Object.fromEntries(Object.entries(peta).map(([k, f]) => [k, f(r)])) }));

    const wb = new ExcelJS.Workbook();
    wb.creator = biz.name;
    wb.created = new Date();
    lembar(wb, 'Produk', [['Nama', 'name'], ['Barcode', 'barcode'], ['Kategori', 'kategori'], ['Satuan', 'unit'], ['Harga jual', 'price'], ['Harga modal', 'cost'], ['Stok', 'stock'], ['Stok minimum', 'min_stock'], ['Lacak stok', 'track_stock'], ['Aktif', 'active']],
      rata(prods, { kategori: (r) => (r.categories as { name?: string } | null)?.name ?? '', cost: (r) => modal.get(String(r.id)) ?? '' }));
    lembar(wb, 'Penjualan', [['Nomor nota', 'number'], ['Waktu (UTC)', 'created_at'], ['Pelanggan', 'pelanggan'], ['Cara bayar', 'method'], ['Status', 'status'], ['Subtotal', 'subtotal'], ['Diskon', 'discount'], ['Total', 'total'], ['Dibayar', 'paid'], ['Jatuh tempo', 'due_date'], ['Alasan batal', 'cancel_reason']],
      rata(sales, { pelanggan: (r) => (r.customers as { name?: string } | null)?.name ?? '' }));
    lembar(wb, 'Item nota', [['Nama', 'name'], ['Jumlah', 'qty'], ['Subtotal', 'subtotal'], ['Modal satuan', 'cost']], items);
    lembar(wb, 'Pelanggan', [['Nama', 'name'], ['Telepon', 'phone']], pel);
    lembar(wb, 'Kas', [['Waktu (UTC)', 'created_at'], ['Jenis', 'kind'], ['Akun', 'account'], ['Kategori', 'category'], ['Jumlah', 'amount'], ['Catatan', 'note'], ['Sumber', 'source']], kas);
    lembar(wb, 'Riwayat stok', [['Waktu (UTC)', 'created_at'], ['Produk', 'produk'], ['Jenis', 'kind'], ['Perubahan', 'qty'], ['Saldo', 'balance_after'], ['Catatan', 'note']],
      rata(stok, { produk: (r) => (r.products as { name?: string } | null)?.name ?? '' }));
    lembar(wb, 'Retur', [['Waktu (UTC)', 'created_at'], ['Nota', 'nota'], ['Alasan', 'reason'], ['Uang kembali', 'refund'], ['Total sebelum', 'total_before'], ['Total sesudah', 'total_after'], ['Barang', 'items']],
      rata(retur, { nota: (r) => (r.sales as { number?: string } | null)?.number ?? '' }));

    const buf = await wb.xlsx.writeBuffer();
    const slug = biz.name.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'usaha';
    return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="cadangan-${slug}-${new Date().toISOString().slice(0, 10)}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Cadangan belum bisa dibuat. Coba lagi.' }, { status: 500 });
  }
}
