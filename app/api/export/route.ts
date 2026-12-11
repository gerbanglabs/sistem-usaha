import { NextResponse, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { COOKIE_USAHA } from '@/lib/session';
import { PERIODE_LABEL, parsePeriode } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RP = '"Rp" #,##0';
const PAGE = 1000;

type Result<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** Ambil semua baris (PostgREST membatasi 1000 per permintaan). Berhenti di 50.000 baris. */
async function fetchAll<T>(build: (from: number, to: number) => Result<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 50000; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error('Gagal mengambil data');
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

function styleHeader(ws: ExcelJS.Worksheet) {
  const r = ws.getRow(1);
  r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F46C8' } };
  r.alignment = { vertical: 'middle' };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

type Sale = {
  number: string; created_at: string; method: string; status: string;
  subtotal: number; discount: number; service: number; tax: number; total: number; paid: number; cost_total: number;
  customers: { name: string } | null;
};
type SaleRaw = Omit<Sale, 'cost_total'>;
type Item = { name: string; qty: number; subtotal: number; cost: number };
type Prod = { id: string; name: string; stock: number; unit: string; cost: number; price: number; track_stock: boolean; categories: { name: string } | null };
type ProdRaw = Omit<Prod, 'cost'>;

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Silakan masuk dulu' }, { status: 401 });

  // Usaha aktif dari cookie, dicocokkan dengan keanggotaan di database (cookie palsu tidak memberi akses)
  const { data: ms } = await supabase
    .from('members')
    .select('role, businesses(id, name, timezone)')
    .eq('user_id', user.id)
    .order('created_at');
  const list = (ms ?? []).filter((x) => x.businesses);
  const dipilih = (await cookies()).get(COOKIE_USAHA)?.value;
  const m = list.find((x) => (x.businesses as unknown as { id: string }).id === dipilih) ?? list[0];
  const biz = (m?.businesses ?? null) as unknown as { id: string; name: string; timezone: string } | null;
  if (!m || !biz) return NextResponse.json({ error: 'Usaha tidak ditemukan' }, { status: 404 });
  if (m.role !== 'owner' && m.role !== 'admin') {
    return NextResponse.json({ error: 'Ekspor hanya untuk pemilik dan admin' }, { status: 403 });
  }

  const periode = parsePeriode(request.nextUrl.searchParams.get('periode') ?? undefined);
  const { data: bounds } = await supabase.rpc('period_bounds', { p_business: biz.id, p_period: periode });
  const b = (bounds as { from_ts: string; to_ts: string }[] | null)?.[0];
  if (!b) return NextResponse.json({ error: 'Periode tidak valid' }, { status: 400 });

  try {
    // Modal dan laba tidak bisa dibaca langsung dari tabel (hanya lewat fungsi khusus pemilik/admin).
    const [salesRaw, costRows, items, prodsRaw, prodCosts] = await Promise.all([
      fetchAll<SaleRaw>((f, t) =>
        supabase
          .from('sales')
          .select('number, created_at, method, status, subtotal, discount, service, tax, total, paid, customers(name)')
          .eq('business_id', biz.id).gte('created_at', b.from_ts).lt('created_at', b.to_ts)
          .order('created_at', { ascending: false }).range(f, t) as unknown as Result<SaleRaw>),
      fetchAll<{ number: string; cost_total: number }>((f, t) =>
        supabase.rpc('sale_costs', { p_business: biz.id, p_from: b.from_ts, p_to: b.to_ts }).range(f, t) as unknown as Result<{ number: string; cost_total: number }>),
      fetchAll<Item>((f, t) =>
        supabase.rpc('export_items', { p_business: biz.id, p_from: b.from_ts, p_to: b.to_ts }).range(f, t) as unknown as Result<Item>),
      fetchAll<ProdRaw>((f, t) =>
        supabase
          .from('products')
          .select('id, name, stock, unit, price, track_stock, categories(name)')
          .eq('business_id', biz.id).eq('active', true).order('name').range(f, t) as unknown as Result<ProdRaw>),
      fetchAll<{ id: string; cost: number }>((f, t) =>
        supabase.rpc('product_costs', { p_business: biz.id }).range(f, t) as unknown as Result<{ id: string; cost: number }>),
    ]);
    const costBySale = new Map(costRows.map((c) => [c.number, Number(c.cost_total)]));
    const costByProd = new Map(prodCosts.map((c) => [c.id, Number(c.cost)]));
    const sales: Sale[] = salesRaw.map((x) => ({ ...x, cost_total: costBySale.get(x.number) ?? 0 }));
    const prods: Prod[] = prodsRaw.map((x) => ({ ...x, cost: costByProd.get(x.id) ?? 0 }));

    const tz = biz.timezone;
    const waktu = (iso: string) =>
      new Date(iso)
        .toLocaleString('id-ID', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
        .replace(/\./g, ':').replace(',', '');

    const aktif = sales.filter((s) => s.status !== 'batal');
    const omzet = aktif.reduce((a, s) => a + Number(s.total) - Number(s.tax), 0); // omzet tanpa pajak
    const modal = aktif.reduce((a, s) => a + Number(s.cost_total), 0);
    const L = Math.max(sales.length + 1, 2); // baris terakhir sheet Penjualan (untuk rumus)

    const wb = new ExcelJS.Workbook();
    wb.creator = biz.name;
    wb.created = new Date();

    /* 1. Ringkasan */
    const sm = wb.addWorksheet('Ringkasan', { properties: { tabColor: { argb: 'FF1F46C8' } } });
    sm.columns = [{ width: 26 }, { width: 24 }];
    sm.addRow([biz.name]).font = { bold: true, size: 16 };
    sm.addRow(['Periode', PERIODE_LABEL[periode]]);
    sm.addRow(['Dibuat', waktu(new Date().toISOString())]);
    sm.addRow([]);
    const lines: [string, ExcelJS.CellValue, string][] = [
      ['Omzet (tanpa pajak)', { formula: `SUMIFS(Penjualan!J2:J${L},Penjualan!E2:E${L},"<>batal")-SUMIFS(Penjualan!I2:I${L},Penjualan!E2:E${L},"<>batal")`, result: omzet }, RP],
      ['Modal barang terjual', { formula: `SUMIFS(Penjualan!L2:L${L},Penjualan!E2:E${L},"<>batal")`, result: modal }, RP],
      ['Laba kotor', { formula: 'B5-B6', result: omzet - modal }, RP],
      ['Margin', { formula: 'IF(B5=0,0,B7/B5)', result: omzet > 0 ? (omzet - modal) / omzet : 0 }, '0.0%'],
      ['Jumlah transaksi', { formula: `COUNTIFS(Penjualan!E2:E${L},"<>batal")`, result: aktif.length }, '#,##0'],
      ['Transaksi dibatalkan', { formula: `COUNTIFS(Penjualan!E2:E${L},"batal")`, result: sales.length - aktif.length }, '#,##0'],
    ];
    lines.forEach(([label, val, fmt]) => {
      const r = sm.addRow([label, val]);
      r.getCell(1).font = { bold: true };
      r.getCell(2).numFmt = fmt;
    });

    /* 2. Penjualan */
    const wsP = wb.addWorksheet('Penjualan');
    wsP.columns = [
      { header: 'Nomor nota', key: 'n', width: 14 }, { header: 'Waktu', key: 'w', width: 18 }, { header: 'Pelanggan', key: 'c', width: 22 },
      { header: 'Cara bayar', key: 'm', width: 12 }, { header: 'Status', key: 's', width: 10 },
      { header: 'Subtotal', key: 'sub', width: 14, style: { numFmt: RP } }, { header: 'Diskon', key: 'd', width: 12, style: { numFmt: RP } },
      { header: 'Service', key: 'sv', width: 12, style: { numFmt: RP } }, { header: 'Pajak', key: 'tx', width: 12, style: { numFmt: RP } },
      { header: 'Total', key: 't', width: 14, style: { numFmt: RP } }, { header: 'Dibayar', key: 'p', width: 14, style: { numFmt: RP } },
      { header: 'Modal', key: 'cost', width: 14, style: { numFmt: RP } }, { header: 'Laba', key: 'lb', width: 14, style: { numFmt: RP } },
    ];
    styleHeader(wsP);
    sales.forEach((s, i) => {
      const r = i + 2;
      wsP.addRow({
        n: s.number, w: waktu(s.created_at), c: s.customers?.name ?? '', m: s.method, s: s.status,
        sub: Number(s.subtotal), d: Number(s.discount), sv: Number(s.service), tx: Number(s.tax), t: Number(s.total), p: Number(s.paid), cost: Number(s.cost_total),
      });
      wsP.getCell(`M${r}`).value = { formula: `J${r}-I${r}-L${r}`, result: Number(s.total) - Number(s.tax) - Number(s.cost_total) }; // laba = total - pajak - modal
      if (s.status === 'batal') wsP.getRow(r).font = { color: { argb: 'FF8A94AD' }, strike: true };
    });

    /* 3. Per produk */
    const agg = new Map<string, { qty: number; omzet: number; modal: number }>();
    items.forEach((i) => {
      const a = agg.get(i.name) ?? { qty: 0, omzet: 0, modal: 0 };
      a.qty += Number(i.qty);
      a.omzet += Number(i.subtotal);
      a.modal += Number(i.cost) * Number(i.qty);
      agg.set(i.name, a);
    });
    const wsI = wb.addWorksheet('Per produk');
    wsI.columns = [
      { header: 'Nama', key: 'n', width: 30 }, { header: 'Jumlah terjual', key: 'q', width: 16, style: { numFmt: '#,##0.###' } },
      { header: 'Omzet', key: 'o', width: 16, style: { numFmt: RP } }, { header: 'Modal', key: 'm', width: 16, style: { numFmt: RP } },
      { header: 'Laba', key: 'l', width: 16, style: { numFmt: RP } },
    ];
    styleHeader(wsI);
    [...agg.entries()].sort((a, c) => c[1].omzet - a[1].omzet).forEach(([n, a], i) => {
      wsI.addRow({ n, q: a.qty, o: a.omzet, m: a.modal });
      wsI.getCell(`E${i + 2}`).value = { formula: `C${i + 2}-D${i + 2}`, result: a.omzet - a.modal };
    });

    /* 4. Stok */
    const wsS = wb.addWorksheet('Stok');
    wsS.columns = [
      { header: 'Nama', key: 'n', width: 30 }, { header: 'Kategori', key: 'k', width: 16 },
      { header: 'Stok', key: 's', width: 12, style: { numFmt: '#,##0.###' } }, { header: 'Satuan', key: 'u', width: 10 },
      { header: 'Harga modal', key: 'c', width: 14, style: { numFmt: RP } }, { header: 'Nilai persediaan', key: 'v', width: 18, style: { numFmt: RP } },
      { header: 'Harga jual', key: 'p', width: 14, style: { numFmt: RP } },
    ];
    styleHeader(wsS);
    prods.filter((p) => p.track_stock).forEach((p, i) => {
      wsS.addRow({ n: p.name, k: p.categories?.name ?? '', s: Number(p.stock), u: p.unit, c: Number(p.cost), p: Number(p.price) });
      wsS.getCell(`F${i + 2}`).value = { formula: `C${i + 2}*E${i + 2}`, result: Number(p.stock) * Number(p.cost) };
    });

    const buf = await wb.xlsx.writeBuffer();
    const slug = biz.name.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'usaha';
    const tgl = new Date().toLocaleDateString('en-CA', { timeZone: tz });
    return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="laporan-${slug}-${periode}-${tgl}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Laporan belum bisa dibuat. Coba lagi.' }, { status: 500 });
  }
}
