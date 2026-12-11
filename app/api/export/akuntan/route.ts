import { NextResponse, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { COOKIE_USAHA } from '@/lib/session';
import { rentangBulan, awalHariUtc, hariBerikut, aman } from '@/lib/akuntan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RP = '"Rp" #,##0';
const PAGE = 1000;
type Result<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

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

function kepala(ws: ExcelJS.Worksheet) {
  const r = ws.getRow(1);
  r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F46C8' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

type Laporan = {
  dari: string; sampai: string; zona_waktu: string; nota: number; nota_batal: number; omzet: number; pajak: number; service: number; diskon: number;
  hpp: number; pendapatan_lain: number; laba_kotor: number; biaya: { kategori: string; jumlah: number }[]; total_biaya: number; laba_bersih: number;
  belanja_bahan_tidak_dihitung: number; pembelian_barang: number; modal_disetor: number; prive: number; pinjaman_masuk: number;
  kas: { akun: string; awal: number; masuk: number; keluar: number; akhir: number }[];
};

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Silakan masuk dulu' }, { status: 401 });

  const { data: ms } = await supabase.from('members').select('role, businesses(id, name, timezone)').eq('user_id', user.id).order('created_at');
  const list = (ms ?? []).filter((x) => x.businesses);
  const dipilih = (await cookies()).get(COOKIE_USAHA)?.value;
  const m = list.find((x) => (x.businesses as unknown as { id: string }).id === dipilih) ?? list[0];
  const biz = (m?.businesses ?? null) as unknown as { id: string; name: string; timezone: string } | null;
  if (!m || !biz) return NextResponse.json({ error: 'Usaha tidak ditemukan' }, { status: 404 });
  if (m.role !== 'owner' && m.role !== 'admin') return NextResponse.json({ error: 'Laporan akuntan hanya untuk pemilik dan admin' }, { status: 403 });

  const bulan = request.nextUrl.searchParams.get('bulan');
  const r = rentangBulan(bulan);
  if (!r) return NextResponse.json({ error: 'Bulan tidak valid (format 2026-03)' }, { status: 400 });

  const { data: lap, error: eLap } = await supabase.rpc('rpt_akuntan', { p_business: biz.id, p_from: r.dari, p_to: r.sampai });
  if (eLap || !lap) return NextResponse.json({ error: 'Laporan belum bisa dibuat. Coba lagi.' }, { status: 500 });
  const L = lap as Laporan;
  const tz = L.zona_waktu || biz.timezone;
  const fromTs = awalHariUtc(r.dari, tz);
  const toTs = awalHariUtc(hariBerikut(r.sampai), tz);

  try {
    const [salesRaw, costRows, items, kasRows, beliRows, piutang, hutang] = await Promise.all([
      fetchAll<{ number: string; created_at: string; method: string; status: string; subtotal: number; discount: number; service: number; tax: number; total: number; customers: { name: string } | null }>((f, t) =>
        supabase.from('sales').select('number, created_at, method, status, subtotal, discount, service, tax, total, customers(name)')
          .eq('business_id', biz.id).gte('created_at', fromTs).lt('created_at', toTs).order('created_at').range(f, t) as never),
      fetchAll<{ number: string; cost_total: number }>((f, t) => supabase.rpc('sale_costs', { p_business: biz.id, p_from: fromTs, p_to: toTs }).range(f, t) as never),
      fetchAll<{ name: string; qty: number; subtotal: number; cost: number }>((f, t) => supabase.rpc('export_items', { p_business: biz.id, p_from: fromTs, p_to: toTs }).range(f, t) as never),
      fetchAll<{ created_at: string; kind: string; account: string; category: string; amount: number; note: string | null; source: string }>((f, t) =>
        supabase.from('cash_entries').select('created_at, kind, account, category, amount, note, source')
          .eq('business_id', biz.id).gte('created_at', fromTs).lt('created_at', toTs).order('created_at').range(f, t) as never),
      fetchAll<{ number: string; created_at: string; total: number; paid: number; status: string; suppliers: { name: string } | null }>((f, t) =>
        supabase.from('purchases').select('number, created_at, total, paid, status, suppliers(name)')
          .eq('business_id', biz.id).gte('created_at', fromTs).lt('created_at', toTs).order('created_at').range(f, t) as never),
      fetchAll<{ number: string; created_at: string; total: number; paid: number; customers: { name: string } | null }>((f, t) =>
        supabase.from('sales').select('number, created_at, total, paid, customers(name)')
          .eq('business_id', biz.id).eq('status', 'tempo').order('created_at').range(f, t) as never),
      fetchAll<{ number: string; created_at: string; total: number; paid: number; due_date: string | null; suppliers: { name: string } | null }>((f, t) =>
        supabase.from('purchases').select('number, created_at, total, paid, due_date, suppliers(name)')
          .eq('business_id', biz.id).eq('status', 'hutang').order('created_at').range(f, t) as never),
    ]);
    const biaya = new Map(costRows.map((c) => [c.number, Number(c.cost_total)]));
    const waktu = (iso: string) => new Date(iso).toLocaleString('id-ID', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\./g, ':').replace(',', '');
    const tglSkrg = new Date().toLocaleDateString('en-CA', { timeZone: tz });

    const wb = new ExcelJS.Workbook();
    wb.creator = biz.name;
    wb.created = new Date();

    /* Ringkasan */
    const sm = wb.addWorksheet('Ringkasan', { properties: { tabColor: { argb: 'FF1F46C8' } } });
    sm.columns = [{ width: 44 }, { width: 22 }];
    sm.addRow([aman(biz.name)]).font = { bold: true, size: 16 };
    sm.addRow(['Periode', `${r.dari} s/d ${r.sampai}`]);
    sm.addRow(['Zona waktu', tz]);
    sm.addRow(['Dibuat', waktu(new Date().toISOString())]);
    sm.addRow([]);
    const baris = (label: string, nilai: number, tebal = false, fmt = RP) => {
      const x = sm.addRow([label, nilai]);
      x.getCell(2).numFmt = fmt;
      if (tebal) x.font = { bold: true };
    };
    const judul = (t: string) => { const x = sm.addRow([t]); x.font = { bold: true, color: { argb: 'FF1F46C8' } }; };
    judul('Laba rugi');
    baris('Penjualan bersih (tanpa pajak)', Number(L.omzet));
    baris('Harga pokok penjualan (HPP)', Number(L.hpp));
    baris('Laba kotor penjualan', Number(L.laba_kotor), true);
    baris('Pendapatan lain', Number(L.pendapatan_lain));
    L.biaya.forEach((b) => baris(`Biaya: ${aman(b.kategori)}`, Number(b.jumlah)));
    baris('Total biaya', Number(L.total_biaya));
    baris('Laba bersih', Number(L.laba_bersih), true);
    sm.addRow([]);
    judul('Di luar laba rugi');
    baris('Belanja bahan (diperlakukan sebagai persediaan, bukan biaya)', Number(L.belanja_bahan_tidak_dihitung));
    baris('Pembelian barang untuk dijual', Number(L.pembelian_barang));
    baris('Setoran modal', Number(L.modal_disetor));
    baris('Prive (diambil pemilik)', Number(L.prive));
    baris('Pinjaman diterima', Number(L.pinjaman_masuk));
    sm.addRow([]);
    judul('Info penjualan');
    baris('Pajak dipungut', Number(L.pajak));
    baris('Service', Number(L.service));
    baris('Diskon', Number(L.diskon));
    baris('Jumlah nota', Number(L.nota), false, '#,##0');
    baris('Nota dibatalkan', Number(L.nota_batal), false, '#,##0');
    sm.addRow([]);
    judul('Kas dan rekening');
    const h = sm.addRow(['Akun / saldo awal / masuk / keluar / akhir']);
    h.font = { italic: true };
    L.kas.forEach((k) => {
      sm.addRow([k.akun, Number(k.awal), Number(k.masuk), Number(k.keluar), Number(k.akhir)]).eachCell((c, i) => { if (i > 1) c.numFmt = RP; });
    });
    sm.addRow([]);
    ['Catatan:', 'Laporan ini membantu akuntan menyusun pembukuan. Ini bukan laporan keuangan yang diaudit.',
      'Prive dan setoran modal tidak mempengaruhi laba. Pinjaman tidak dihitung sebagai kewajiban di neraca aplikasi.',
      `Sheet Piutang dan Hutang adalah posisi per ${tglSkrg} (tanggal ekspor), bukan posisi akhir periode.`].forEach((t) => { sm.addRow([t]); });

    /* Kas per akun (ringkas) sebagai sheet tabel */
    const wsK = wb.addWorksheet('Saldo kas');
    wsK.columns = [{ header: 'Akun', key: 'a', width: 14 }, { header: 'Saldo awal', key: 'w', width: 18, style: { numFmt: RP } }, { header: 'Masuk', key: 'm', width: 16, style: { numFmt: RP } }, { header: 'Keluar', key: 'k', width: 16, style: { numFmt: RP } }, { header: 'Saldo akhir', key: 'z', width: 18, style: { numFmt: RP } }];
    kepala(wsK);
    L.kas.forEach((k, i) => {
      wsK.addRow({ a: k.akun, w: Number(k.awal), m: Number(k.masuk), k: Number(k.keluar) });
      wsK.getCell(`E${i + 2}`).value = { formula: `B${i + 2}+C${i + 2}-D${i + 2}`, result: Number(k.akhir) };
    });

    /* Penjualan */
    const wsP = wb.addWorksheet('Penjualan');
    wsP.columns = [
      { header: 'Nomor nota', key: 'n', width: 14 }, { header: 'Waktu', key: 'w', width: 18 }, { header: 'Pelanggan', key: 'c', width: 22 },
      { header: 'Cara bayar', key: 'm', width: 12 }, { header: 'Status', key: 's', width: 10 },
      { header: 'Subtotal', key: 'sub', width: 14, style: { numFmt: RP } }, { header: 'Diskon', key: 'd', width: 12, style: { numFmt: RP } },
      { header: 'Service', key: 'sv', width: 12, style: { numFmt: RP } }, { header: 'Pajak', key: 'tx', width: 12, style: { numFmt: RP } },
      { header: 'Total', key: 't', width: 14, style: { numFmt: RP } }, { header: 'HPP', key: 'h', width: 14, style: { numFmt: RP } },
    ];
    kepala(wsP);
    salesRaw.forEach((s) => wsP.addRow({ n: aman(s.number), w: waktu(s.created_at), c: aman(s.customers?.name), m: s.method, s: s.status, sub: Number(s.subtotal), d: Number(s.discount), sv: Number(s.service), tx: Number(s.tax), t: Number(s.total), h: biaya.get(s.number) ?? 0 }));

    /* Rincian barang */
    const agg = new Map<string, { qty: number; omzet: number; hpp: number }>();
    items.forEach((i) => { const a = agg.get(i.name) ?? { qty: 0, omzet: 0, hpp: 0 }; a.qty += Number(i.qty); a.omzet += Number(i.subtotal); a.hpp += Number(i.cost) * Number(i.qty); agg.set(i.name, a); });
    const wsI = wb.addWorksheet('Rincian barang');
    wsI.columns = [{ header: 'Barang', key: 'n', width: 30 }, { header: 'Jumlah terjual', key: 'q', width: 16, style: { numFmt: '#,##0.###' } }, { header: 'Penjualan', key: 'o', width: 16, style: { numFmt: RP } }, { header: 'HPP', key: 'h', width: 16, style: { numFmt: RP } }];
    kepala(wsI);
    [...agg.entries()].sort((a, c) => c[1].omzet - a[1].omzet).forEach(([n, a]) => wsI.addRow({ n: aman(n), q: a.qty, o: a.omzet, h: a.hpp }));

    /* Pembelian */
    const wsB = wb.addWorksheet('Pembelian');
    wsB.columns = [{ header: 'Nomor', key: 'n', width: 14 }, { header: 'Waktu', key: 'w', width: 18 }, { header: 'Pemasok', key: 'p', width: 24 }, { header: 'Status', key: 's', width: 10 }, { header: 'Total', key: 't', width: 16, style: { numFmt: RP } }, { header: 'Dibayar', key: 'd', width: 16, style: { numFmt: RP } }];
    kepala(wsB);
    beliRows.forEach((b) => wsB.addRow({ n: aman(b.number), w: waktu(b.created_at), p: aman(b.suppliers?.name), s: b.status, t: Number(b.total), d: Number(b.paid) }));

    /* Buku kas */
    const wsC = wb.addWorksheet('Buku kas');
    wsC.columns = [{ header: 'Waktu', key: 'w', width: 18 }, { header: 'Akun', key: 'a', width: 10 }, { header: 'Jenis', key: 'j', width: 10 }, { header: 'Kategori', key: 'k', width: 22 }, { header: 'Jumlah', key: 'm', width: 16, style: { numFmt: RP } }, { header: 'Sumber', key: 's', width: 12 }, { header: 'Catatan', key: 'c', width: 30 }];
    kepala(wsC);
    kasRows.forEach((k) => wsC.addRow({ w: waktu(k.created_at), a: k.account, j: k.kind, k: aman(k.category), m: Number(k.amount), s: k.source, c: aman(k.note) }));

    /* Modal dan prive */
    const wsM = wb.addWorksheet('Modal dan prive');
    wsM.columns = [{ header: 'Waktu', key: 'w', width: 18 }, { header: 'Jenis', key: 'j', width: 16 }, { header: 'Akun', key: 'a', width: 10 }, { header: 'Jumlah', key: 'm', width: 16, style: { numFmt: RP } }, { header: 'Catatan', key: 'c', width: 30 }];
    kepala(wsM);
    kasRows.filter((k) => k.source === 'manual' && (k.category === 'Prive' || k.category === 'Setoran modal')).forEach((k) => wsM.addRow({ w: waktu(k.created_at), j: k.category, a: k.account, m: Number(k.amount), c: aman(k.note) }));

    /* Piutang dan hutang saat ini */
    const wsU = wb.addWorksheet('Piutang saat ini');
    wsU.columns = [{ header: 'Nomor nota', key: 'n', width: 14 }, { header: 'Tanggal', key: 'w', width: 18 }, { header: 'Pelanggan', key: 'c', width: 24 }, { header: 'Total', key: 't', width: 16, style: { numFmt: RP } }, { header: 'Sudah dibayar', key: 'p', width: 16, style: { numFmt: RP } }, { header: 'Sisa', key: 's', width: 16, style: { numFmt: RP } }];
    kepala(wsU);
    piutang.forEach((p) => wsU.addRow({ n: aman(p.number), w: waktu(p.created_at), c: aman(p.customers?.name), t: Number(p.total), p: Number(p.paid), s: Number(p.total) - Number(p.paid) }));
    const wsH = wb.addWorksheet('Hutang saat ini');
    wsH.columns = [{ header: 'Nomor', key: 'n', width: 14 }, { header: 'Tanggal', key: 'w', width: 18 }, { header: 'Pemasok', key: 'c', width: 24 }, { header: 'Jatuh tempo', key: 'j', width: 14 }, { header: 'Total', key: 't', width: 16, style: { numFmt: RP } }, { header: 'Sudah dibayar', key: 'p', width: 16, style: { numFmt: RP } }, { header: 'Sisa', key: 's', width: 16, style: { numFmt: RP } }];
    kepala(wsH);
    hutang.forEach((p) => wsH.addRow({ n: aman(p.number), w: waktu(p.created_at), c: aman(p.suppliers?.name), j: p.due_date ?? '', t: Number(p.total), p: Number(p.paid), s: Number(p.total) - Number(p.paid) }));

    const buf = await wb.xlsx.writeBuffer();
    const slug = biz.name.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'usaha';
    return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="akuntan-${slug}-${bulan}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Laporan belum bisa dibuat. Coba lagi.' }, { status: 500 });
  }
}
