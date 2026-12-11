// Tiruan Supabase (GoTrue + PostgREST) dengan data contoh, hanya untuk uji render. Port 54321.
const http = require('http');
const UID = '11111111-1111-1111-1111-111111111111', BID = 'b0000000-0000-0000-0000-000000000001';
const S = { role: 'owner', sesi: true, empty: false, failNext: false, multi: false, evil: false, rejectSale: false, expired: false, selisih: false, dupe: false, sub: 'coba', sisa: 14, admin: false, hook: '', bills: false, opsi: false, resep: false, grosir: false, exp: false, scan: false, promo: false, hp: false, psn: false, kembali: false, kirim: false, po: false, logo: false, cabang: false, lgn: false, qr: false, qrst: 'baru', qrtutup: false, qrerr: false, paket: false, absen: 'keluar' };
const log = [];
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date(), iso = (offMin = 0) => new Date(now.getTime() - offMin * 60000).toISOString();
const day = (off) => ymd(new Date(now.getTime() + off * 86400000));

const biz = { id: BID, name: 'Toko Berkah', type: 'retail', timezone: 'Asia/Makassar', modules: ['barcode', 'retur'], allow_negative_stock: false, loyalty_rupiah: 10000, tax_pct: 0, service_pct: 0, address: null, phone: null, receipt_footer: null, created_at: iso() };
const cats = [{ id: 'c1', business_id: BID, name: 'Minuman' }, { id: 'c2', business_id: BID, name: 'Makanan' }, { id: 'c3', business_id: BID, name: 'Sembako' }];
const P = (id, name, price, stock, min, cat, extra = {}) => ({ id, business_id: BID, category_id: cat, name, price, cost: Math.round(price * 0.72), unit: 'pcs', track_stock: true, stock, min_stock: min, barcode: null, active: true, categories: { name: cats.find((c) => c.id === cat)?.name }, ...extra });
const products = [
  P('p1', 'Kopi sachet', 2500, 120, 20, 'c1'), P('p2', 'Teh celup', 7500, 35, 10, 'c1'), P('p3', 'Air mineral 600ml', 4000, 60, 12, 'c1'),
  P('p4', 'Mi instan', 3500, 80, 20, 'c2'), P('p5', 'Gula 1 kg', 16000, 4, 5, 'c3'), P('p6', 'Minyak 1 L', 18000, 3, 5, 'c3'),
  P('p7', 'Jasa antar', 10000, 0, 0, null, { track_stock: false }), P('p8', 'Beras lama', 60000, 0, 0, 'c3', { active: false }),
];
const customers = [{ id: 'u1', name: 'Bu Ani', phone: '081234567890', note: null }, { id: 'u2', name: 'Pak Budi', phone: null, note: 'langganan' }];
const sale = (id, number, status, method, total, extra = {}) => ({
  id, business_id: BID, number, status, method, subtotal: total, discount: 0, total, paid: status === 'tempo' ? 0 : total, received: method === 'tunai' ? total + 5000 : null,
  cost_total: Math.round(total * 0.72), service: 0, tax: 0, pay_split: false, due_date: null, note: null, cancel_reason: status === 'batal' ? 'salah input' : null, created_at: iso(30), customer_id: null, customers: null,
  sale_items: [{ id: 'i1', name: 'Kopi sachet', qty: 2, price: 2500, subtotal: 5000, note: extra.cafeNote ?? null }, { id: 'i2', name: 'Gula 1 kg', qty: 1, price: 16000, subtotal: 16000, note: null }], ...extra,
});
const saleCafe = sale('s5', 'NB-000005', 'selesai', 'tunai', 24255, { subtotal: 21000, service: 1050, tax: 2205, pay_split: true, received: 30000, cafeNote: 'less sugar', created_at: iso(20) });
const sales = [
  sale('s1', 'NB-000003', 'selesai', 'tunai', 21000),
  sale('s2', 'NB-000002', 'tempo', 'tempo', 54000, { paid: 4000, due_date: day(-2), customer_id: 'u1', customers: { id: 'u1', name: 'Bu Ani', phone: '081234567890' }, created_at: iso(300) }),
  sale('s3', 'NB-000001', 'batal', 'qris', 8000, { created_at: iso(900) }),
  sale('s4', 'NB-000004', 'tempo', 'tempo', 200000, { due_date: day(5), customer_id: 'u2', customers: { id: 'u2', name: 'Pak Budi', phone: null }, created_at: iso(500) }),
];
const cash = [
  { id: 'e1', kind: 'masuk', account: 'tunai', category: 'Penjualan', amount: 21000, note: 'Nota NB-000003', source: 'sale', created_at: iso(30) },
  { id: 'e2', kind: 'keluar', account: 'tunai', category: 'Listrik dan air', amount: 120000, note: null, source: 'manual', created_at: iso(200) },
];
const moves = [{ id: 'm1', kind: 'masuk', qty: 120, balance_after: 120, note: 'Stok awal', created_at: iso(5000) }, { id: 'm2', kind: 'jual', qty: -2, balance_after: 118, note: null, created_at: iso(60) }];
const closed = [{ id: 'cs1', closed_at: iso(1500), expected_cash: 500000, counted_cash: 494000, diff: -6000 }];

const series = (period) => {
  const out = [];
  if (period === 'hari') for (let h = 0; h < 24; h++) out.push({ bucket: `${day(0)}T${pad(h)}:00:00`, omzet: h >= 8 && h <= 20 ? 40000 + h * 9000 : 0, trx: h >= 8 && h <= 20 ? 3 : 0 });
  else { const n = period === 'minggu' ? 7 : 30; for (let i = n - 1; i >= 0; i--) out.push({ bucket: `${day(-i)}T00:00:00`, omzet: 600000 + ((i * 137) % 9) * 110000, trx: 12 + (i % 7) }); }
  return out;
};
const BID2 = 'b0000000-0000-0000-0000-000000000002';
const members = [
  { user_id: UID, email: 'pemilik@toko.id', role: 'owner', joined_at: iso(90000), is_me: true },
  { user_id: 'u-admin', email: 'sari@toko.id', role: 'admin', joined_at: iso(50000), is_me: false },
  { user_id: 'u-kasir', email: 'budi@toko.id', role: 'kasir', joined_at: iso(20000), is_me: false },
];
const purchases = [
  { id: 'pb1', number: 'PB-000002', total: 500000, paid: 100000, status: 'hutang', due_date: day(-3), created_at: iso(600), suppliers: { name: 'CV Maju Jaya', phone: '081111' }, purchase_items: [{ id: 'pi1', name: 'Udang vaname', qty: 20, cost: 25000 }] },
  { id: 'pb2', number: 'PB-000001', total: 250000, paid: 250000, status: 'lunas', due_date: null, created_at: iso(5000), suppliers: null },
];
const activity = [
  { id: 'a1', created_at: iso(10), email: 'budi@toko.id', action: 'kas_manual', detail: { jenis: 'keluar', akun: 'tunai', kategori: 'Lain-lain', jumlah: 5000, catatan: 'beli kantong' } },
  { id: 'a2', created_at: iso(60), email: 'pemilik@toko.id', action: 'produk_diubah', detail: { produk: 'Kopi sachet', harga: [2500, 3000], modal: [1800, 1800], aktif: [true, true] } },
  { id: 'a3', created_at: iso(90), email: 'pemilik@toko.id', action: 'transaksi_dibatalkan', detail: { nomor: 'NB-000001', total: 8000, alasan: '<img src=x onerror=alert(1)>' } },
];
const rpc = {
  product_costs: () => products.map((p) => ({ id: p.id, cost: p.cost })),
  sale_costs: () => sales.map((x) => ({ number: x.number, cost_total: x.cost_total })),
  export_items: () => sales[0].sale_items.map((i) => ({ ...i, cost: 1800 })),
  my_subscription: () => ({ status: S.sub, tier: S.sub === 'berakhir' ? null : S.sub === 'aktif' ? 'usaha' : 'trial', sampai: new Date(Date.now() + S.sisa * 86400000).toISOString(), sisa_hari: S.sisa, maks_produk: 1000, maks_anggota: 3, produk: 12, anggota: 2 }),
  list_plans: () => [
    { code: 'usaha_bulan', tier: 'usaha', name: 'Usaha 1 bulan', price: 49000, days: 30, lynk_url: 'https://lynk.id/toko/usaha-bulan', max_products: 1000, max_members: 3 },
    { code: 'bisnis_bulan', tier: 'bisnis', name: 'Bisnis 1 bulan', price: 99000, days: 30, lynk_url: null, max_products: 5000, max_members: 10 }],
  public_plans: () => [
    { code: 'usaha_bulan', tier: 'usaha', name: 'Usaha 1 bulan', price: 49000, days: 30, max_products: 1000, max_members: 3 },
    { code: 'usaha_tahun', tier: 'usaha', name: 'Usaha 1 tahun', price: 490000, days: 365, max_products: 1000, max_members: 3 },
    { code: 'bisnis_bulan', tier: 'bisnis', name: 'Bisnis 1 bulan', price: 99000, days: 30, max_products: 5000, max_members: 10 },
    { code: 'bisnis_tahun', tier: 'bisnis', name: 'Bisnis 1 tahun', price: 990000, days: 365, max_products: 5000, max_members: 10 }],
  my_payments: () => [{ created_at: iso(5000), plan_name: 'Usaha 1 bulan', amount: 49000, status: 'applied', source: 'lynk' }],
  am_i_admin: () => S.admin,
  admin_overview: () => ({ usaha: 12, coba: 5, berbayar: 4, berakhir: 3, pending: 1, pendapatan_30: 396000, mrr: 294000 }),
  admin_list_payments: () => [{ id: 'pay1', created_at: iso(30), source: 'lynk', ref: 'LYNK-77', payer_email: 'lain@x.id', amount: 49000, status: 'pending', note: 'Email pembeli tidak cocok dengan akun mana pun', business_id: null, business_name: null, plan_code: null }],
  admin_list_businesses: () => [{ id: BID, name: 'Toko Berkah', type: 'retail', owner_email: 'pemilik@toko.id', access: 'trial', trial_ends: iso(-5000), paid_until: null, plan_code: null, members: 2, products: 12, created_at: iso(9000) }],
  admin_list_plans: () => [{ code: 'usaha_bulan', tier: 'usaha', name: 'Usaha 1 bulan', price: 49000, days: 30, lynk_url: null, active: true, sort: 1 }],
  admin_set_subscription: () => iso(-43200), admin_resolve_payment: () => iso(-43200), admin_ignore_payment: () => null, admin_update_plan: () => null,
  record_cash: () => 'e-new', create_invite: () => 'AAAAA-BBBBB-CCCCC-DDDDD',
  list_members: () => members,
  list_invites: () => [{ id: 'iv1', role: 'kasir', label: 'Rina', created_at: iso(100), expires_at: new Date(now.getTime() + 2 * 86400000).toISOString() }],
  revoke_invite: () => null, set_member_role: () => null, remove_member: () => null, leave_business: () => null,
  accept_invite: (b) => (b.p_code === 'AAAAA-BBBBB-CCCCC-DDDDD' ? BID : null),
  list_activity: () => activity,
  create_purchase: () => 'pb9', pay_payable: () => null, cancel_purchase: () => null,
  rpt_profit_loss: () => ({ omzet: 1250000, pendapatan_lain: 0, hpp: 900000, laba_kotor: 350000, biaya: [{ kategori: 'Sewa tempat', jumlah: 200000 }, { kategori: 'Listrik dan air', jumlah: 120000 }], total_biaya: 320000, laba_bersih: 30000, belanja_bahan_tidak_dihitung: 50000 }),
  customer_stats: (b) => [{ customer_id: 'u1', trx: 8, spent: 640000, last_at: iso(60 * 24 * 45), points_earned: 64, points_used: 10 }, { customer_id: 'u2', trx: 2, spent: 200000, last_at: iso(60 * 24 * 2), points_earned: 20, points_used: 0 }].filter((x) => !b.p_customer || x.customer_id === b.p_customer),
  expiring_lots: () => (S.exp ? [{ lot_id: 'l1', product_id: 'p3', product_name: 'Air mineral 600ml', expires_on: day(2), qty_left: 12, days_left: 2 }] : []), add_lot: () => 'l-new', delete_lot: () => null,
  stock_opname: (b) => ({ diubah: b.p_rows.length }), return_purchase_items: () => ({ total_lama: 500000, total_baru: 400000, uang_kembali: 0 }),
  mark_kitchen_printed: () => null, split_open_bill: () => 'ob-split', merge_open_bills: () => 'ob2',
  rpt_semua_cabang: () => [{ business_id: BID, name: 'Toko Berkah', omzet: 1500000, laba: 400000, trx: 30, piutang: 50000 }, { business_id: BID2, name: 'Warung Kedua', omzet: 700000, laba: 150000, trx: 12, piutang: 0 }],
  transfer_stock: (b) => b.p_id,
  rpt_neraca: () => ({ kas: { tunai: 300000, bank: 500000, ewallet: 20000 }, kas_total: 820000, piutang: 40000, persediaan: 1040000, total_aset: 1900000, hutang_pemasok: 80000, uang_muka_pesanan: 20000, saldo_pelanggan: S.saldo ? 75000 : 0, total_kewajiban: 100000, modal_bersih: 1800000 }),
  save_standing_order: (b) => b.p_id || 'so-new', set_standing_active: () => null, delete_standing_order: () => null, run_standing_order: (b) => b.p_sale_id,
  save_menu_settings: () => 'abcdefghij', accept_self_order: () => 'ob-qr', reject_self_order: () => null, reject_all_self_orders: () => 3,
  public_menu: () => (S.qrtutup ? { nama: 'Warung Berkah', tutup: true } : { nama: 'Warung Berkah', tutup: false, sambutan: 'Selamat datang', wajib_meja: false, kategori: [{ id: 'c1', name: 'Minuman' }, { id: 'c2', name: 'Makanan' }],
    produk: [{ id: 'p2', name: 'Teh celup', price: 7500, unit: 'pcs', category_id: 'c1', tersedia: true }, { id: 'p4', name: 'Mi instan', price: 3500, unit: 'pcs', category_id: 'c2', tersedia: true }, { id: 'p5', name: 'Gula 1 kg', price: 16000, unit: 'pcs', category_id: 'c2', tersedia: false }] }),
  place_self_order: (b) => ({ id: b.p_key, number: 'QR-00001' }),
  self_order_status: () => ({ status: S.qrst, number: 'QR-00001', alasan: S.qrst === 'ditolak' ? 'Menu habis' : null }),
  clock_in: () => 'ab-new', clock_out: () => 'ab-old', save_attendance: (b) => b.p_id || 'ab-new', delete_attendance: () => null, set_commission_rate: () => null,
  rpt_absensi: () => { const all = [{ user_id: UID, email: 'pemilik@toko.id', role: 'owner', hari: 5, shift: 5, jam: 38.5, perlu_dicek: 0, sedang_masuk: S.absen === 'masuk' },
    { user_id: 'u-admin', email: 'sari@toko.id', role: 'admin', hari: 3, shift: 3, jam: 22, perlu_dicek: 0, sedang_masuk: false },
    { user_id: 'u-kasir', email: 'budi@toko.id', role: 'kasir', hari: 4, shift: 5, jam: 27.25, perlu_dicek: S.absen === 'lupa' ? 1 : 0, sedang_masuk: false }]; return S.role === 'kasir' ? all.slice(0, 1) : all; },
  list_attendance: () => { const l = [{ id: 'sh1', user_id: 'u-kasir', email: 'budi@toko.id', clock_in: iso(1500), clock_out: iso(1020), lupa: false, note: null, diedit: false }];
    if (S.absen === 'masuk') l.unshift({ id: 'sh0', user_id: UID, email: 'pemilik@toko.id', clock_in: iso(90), clock_out: null, lupa: false, note: null, diedit: false });
    if (S.absen === 'lupa') l.unshift({ id: 'sh9', user_id: 'u-kasir', email: 'budi@toko.id', clock_in: iso(3000), clock_out: iso(3000), lupa: true, note: null, diedit: false });
    return S.role === 'kasir' ? l.filter((x) => x.user_id === UID) : l; },
  rpt_komisi: () => { const all = [{ user_id: UID, email: 'pemilik@toko.id', role: 'owner', pct: 0, nota: 12, omzet: 1500000, komisi: 0 },
    { user_id: 'u-admin', email: 'sari@toko.id', role: 'admin', pct: 1, nota: 8, omzet: 900000, komisi: 9000 },
    { user_id: 'u-kasir', email: 'budi@toko.id', role: 'kasir', pct: 2.5, nota: 30, omzet: 2400000, komisi: 60000 }]; return S.role === 'kasir' ? all.slice(0, 1) : all; },
  rpt_akuntan: (b) => ({ dari: b.p_from, sampai: b.p_to, zona_waktu: 'Asia/Makassar', nota: 42, nota_batal: 2, omzet: 6000000, pajak: 0, service: 0, diskon: 50000, hpp: 3500000, pendapatan_lain: 200000, laba_kotor: 2500000,
    biaya: [{ kategori: 'Listrik dan air', jumlah: 300000 }, { kategori: '=SUM(A1)', jumlah: 100000 }], total_biaya: 400000, laba_bersih: 2300000, belanja_bahan_tidak_dihitung: 900000, pembelian_barang: 750000, modal_disetor: 1000000, prive: 250000, pinjaman_masuk: 0,
    kas: [{ akun: 'tunai', awal: 1000000, masuk: 5000000, keluar: 3000000, akhir: 3000000 }, { akun: 'bank', awal: 0, masuk: 2000000, keluar: 500000, akhir: 1500000 }, { akun: 'ewallet', awal: 0, masuk: 0, keluar: 0, akhir: 0 }] }),
  saldo_pelanggan_list: () => (S.saldo ? [{ customer_id: 'u1', saldo: 75000 }] : []),
  saldo_riwayat: () => (S.saldo ? [{ id: 'sr1', kind: 'pakai', amount: 25000, account: null, note: 'Nota NB-000009', nota: 'NB-000009', email: 'budi@toko.id', created_at: iso(300) }, { id: 'sr2', kind: 'topup', amount: 100000, account: 'tunai', note: 'hadiah ulang tahun', nota: null, email: 'pemilik@toko.id', created_at: iso(4000) }] : []),
  set_izin: () => null,
  topup_saldo: () => 100000, tarik_saldo: () => 0, bayar_saldo: () => (S.saldo === 'gagal' ? null : 30000),
  set_sale_shipping: () => null, set_logo: () => null, create_po: (b) => b.p_id, cancel_po: () => null, receive_po: (b) => b.p_purchase_id,
  create_order: (b) => b.p_id, add_order_dp: () => null, cancel_order: () => null,
  complete_order: (b) => ({ sale_id: 's5', total: 160000, dp_dipakai: 50000, sisa_bayar: 110000, kembalikan_ke_pelanggan: S.kembali ? 20000 : 0 }),
  save_open_bill: (b) => b.p_id || 'ob-new', cancel_open_bill: () => null, pay_open_bill: () => 's5',
  redeem_points: (b) => ({ sisa: 54 - b.p_points, ulang: false }),
  rpt_summary: () => S.empty ? [{ omzet: 0, laba: 0, trx: 0, prev_omzet: 0, piutang: 0 }] : [{ omzet: 1250000, laba: 350000, trx: 24, prev_omzet: 1100000, piutang: 250000 }],
  rpt_series: (b) => series(b.p_period).map((x) => S.empty ? { ...x, omzet: 0, trx: 0 } : x),
  rpt_top: () => S.empty ? [] : [{ item_name: 'Kopi sachet', total_qty: 48, total_omzet: 120000 }, { item_name: 'Mi instan', total_qty: 36, total_omzet: 126000 }, { item_name: 'Air mineral 600ml', total_qty: 30, total_omzet: 120000 }],
  rpt_cash_flow: () => [S.empty ? { masuk: 0, keluar: 0 } : { masuk: 18400000, keluar: 12150000 }],
  rpt_cash_balance: () => [{ account: 'tunai', balance: S.empty ? 0 : 2450000 }, { account: 'ewallet', balance: S.empty ? 0 : 640000 }, { account: 'bank', balance: S.empty ? 0 : 6100000 }],
  current_session: () => (S.sesi ? [{ id: 'cs0', opened_at: iso(400), opening_cash: 300000, cash_in: 980000, cash_out: 120000, expected_cash: 1160000 }] : []),
  period_bounds: () => [{ from_ts: new Date(now.getTime() - 7 * 86400000).toISOString(), to_ts: new Date(now.getTime() + 86400000).toISOString(), bucket: 'day' }],
  import_products: (b) => ({ dibuat: b.p_rows.length - (S.dupe ? 1 : 0), dilewati: S.dupe ? 1 : 0, daftar_dilewati: S.dupe ? [{ baris: 1, nama: b.p_rows[0].name, alasan: 'Barcode sudah dipakai produk lain' }] : [] }), create_sale: () => 's1', create_business: () => BID, adjust_stock: () => 100, open_session: () => 'cs0', close_session: () => ({ expected: 1160000, counted: 1160000, diff: 0 }), cancel_sale: () => null, delete_business: () => null, update_products: (b) => ({ diperbarui: b.p_rows.length, dilewati: 0, daftar_dilewati: [] }), refund_sale_items: () => ({ dikembalikan: 2500, total_lama: 5000, total_baru: 2500, status: 'selesai' }), pay_receivable: () => null,
};

function table(name, q, accept) {
  if (S.empty && name !== 'members') return [];
  const eq = (k) => (q.get(k) || '').replace(/^eq\./, '');
  switch (name) {
    case 'members': return q.get('select')?.includes('businesses') ? [{ role: S.role, izin: S.izin ? S.izin.split(',') : [], businesses: biz }, ...(S.multi || S.cabang ? [{ role: S.cabang ? 'owner' : 'kasir', businesses: { ...biz, id: BID2, name: 'Warung Kedua' } }] : [])] : q.get('select') === 'user_id,izin' ? [{ user_id: 'u-kasir', izin: S.izin ? S.izin.split(',') : [] }] : [{ role: S.role, business_id: BID }];
    case 'purchases': return purchases;
    case 'suppliers': return [{ id: 'sp1', name: 'CV Maju Jaya' }];
    case 'price_tiers': return S.grosir ? [{ id: 't1', product_id: 'p1', min_qty: 10, price: 2000 }] : [];
    case 'product_units': return S.grosir ? [{ id: '0b000000-0000-0000-0000-000000000001', product_id: 'p1', name: 'Renteng', factor: 10, price: 22000, active: true }] : [];
    case 'stock_lots': return [{ id: 'l1', qty_left: 12, expires_on: day(2), note: 'kiriman 3 Des' }];
    case 'promos': return S.promo ? [{ id: '0c000000-0000-0000-0000-000000000001', name: 'Diskon 10%', kind: 'persen', value: 10, code: null, min_subtotal: 0, starts_on: null, ends_on: null, jam_mulai: null, jam_selesai: null, max_uses: null, used_count: 0, active: true }, { id: '0c000000-0000-0000-0000-000000000002', name: 'Hemat 5rb', kind: 'nominal', value: 5000, code: 'HEMAT5', min_subtotal: 0, starts_on: null, ends_on: null, jam_mulai: null, jam_selesai: null, max_uses: null, used_count: 0, active: true }] : [];
    case 'purchase_orders': return S.po ? [{ id: 'po1', number: 'PO-00001', supplier_id: 'sp1', items: [{ product_id: 'p1', name: 'Kopi sachet', unit: 'pcs', qty: 20, cost: 1500 }, { product_id: 'p2', name: 'Mi instan', unit: 'pcs', qty: 10, cost: 2800 }], est_total: 58000, expected_on: day(3), note: 'kirim pagi', status: 'buka', purchase_id: null, created_at: iso(120), suppliers: { name: 'CV Maju Jaya', phone: '081234567890' } }, { id: 'po0', number: 'PO-00000', supplier_id: 'sp1', items: [{ product_id: 'p1', name: 'Kopi sachet', unit: 'pcs', qty: 5, cost: 1500 }], est_total: 7500, expected_on: null, note: null, status: 'diterima', purchase_id: 'pb1', created_at: iso(5000), suppliers: { name: 'CV Maju Jaya', phone: null } }] : [];
    case 'business_logo': return S.logo ? [{ data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' }] : [];
    case 'stock_transfers': return S.cabang ? [{ id: 't1', from_business: BID, to_business: BID2, number: 'TF-00001', items: [{ name: 'Kopi sachet', unit: 'pcs', qty: 10, dibuat_baru: false }], note: 'kirim pagi', created_at: iso(200) }] : [];
    case 'self_orders': return S.qr ? [{ id: 'q1', number: 'QR-00001', table_label: 'A1', customer_name: 'Budi', note: 'cepat ya', est_total: 18500, created_at: iso(2), items: [{ name: 'Teh celup', qty: 2, note: 'tanpa es' }, { name: 'Mi instan', qty: 1, note: null }] }] : [];
    case 'menu_settings': return S.qr ? [{ slug: 'abcdefghij', enabled: true, excluded: [], welcome: 'Selamat datang', require_table: false }] : [];
    case 'standing_orders': return S.lgn ? [{ id: 'so1', customer_id: 'u1', label: 'Setoran mingguan', items: [{ product_id: 'p1', name: 'Kopi sachet', unit: 'pcs', qty: 5 }], frequency: 'mingguan', next_on: day(-1), term_days: 14, note: null, active: true, last_run_on: null, last_sale_id: null }, { id: 'so2', customer_id: 'u2', label: 'Bulanan', items: [{ product_id: 'p1', name: 'Kopi sachet', unit: 'pcs', qty: 2 }], frequency: 'bulanan', next_on: day(20), term_days: 30, note: null, active: false, last_run_on: day(-10), last_sale_id: 's9' }] : [];
    case 'sale_shipping': return S.kirim ? [{ address: 'Jl. Pelabuhan 5, Makassar', courier: 'Pak Rahman (DD 1234 XY)', fee: 150000 }] : [];
    case 'orders': return S.psn ? [{ id: 'o1', number: 'PSN-00001', customer_id: null, customer_name: 'Resto Laut', items: [{ product_id: 'p1', name: 'Kopi sachet', qty: 2, price: 2500 }], est_total: 160000, dp_amount: 50000, dp_account: 'tunai', due_date: day(3), note: 'tanpa kepala', status: 'buka', sale_id: null, closed_note: null, created_at: iso(300) }, { id: 'o2', number: 'PSN-00002', customer_id: 'u1', customer_name: null, items: [{ product_id: 'p1', name: 'Kopi sachet', qty: 1, price: 2500 }], est_total: 2500, dp_amount: 0, dp_account: 'tunai', due_date: null, note: null, status: 'batal', sale_id: null, closed_note: 'DP dikembalikan', created_at: iso(900) }] : [];
    case 'customer_prices': return S.hp ? [{ id: 'cp1', customer_id: 'u1', product_id: 'p1', price: 2000 }] : [];
    case 'recipe_items': return S.paket ? [{ id: 'r1', ingredient_id: 'p1', qty: 1 }, { id: 'r2', ingredient_id: 'p4', qty: 2 }] : S.resep ? [{ id: 'r1', ingredient_id: 'pb1', qty: 150 }] : [];
    case 'products': { if (q.get('bahan') === 'eq.true') return S.resep ? [{ id: 'pb1', name: 'Susu segar', unit: 'ml' }, { id: 'pb2', name: 'Biji kopi', unit: 'gr' }] : [];
      if (S.scan && q.get('active') === 'eq.true') return products.filter((p) => p.active).map((p) => (p.id === 'p1' ? { ...p, barcode: '8990001' } : p)); const base = q.get('active') === 'eq.true' ? products.filter((p) => p.active) : products; const out = S.evil ? [...base, P('p9', '=HYPERLINK(\"http://evil.example\",\"klik\")', 1000, 5, 1, null)] : base; return S.paket ? (q.get('paket') === 'eq.false' ? out.filter((x) => x.id !== 'p2') : out.map((x) => (x.id === 'p2' ? { ...x, paket: true, track_stock: false, price: 8000 } : x))) : out; }
    case 'open_bills': return S.bills ? [{ id: 'ob1', label: 'Meja 5', items: [{ product_id: 'p2', qty: 2, note: 'less sugar' }], printed: [], created_by: null, created_at: iso(20) }, { id: 'ob2', label: 'Meja 7', items: [{ product_id: 'p1', qty: 1 }], printed: [], created_by: null, created_at: iso(10) }] : [];
    case 'product_options': return S.opsi ? [{ id: '0a000000-0000-0000-0000-000000000001', product_id: 'p2', name: 'Ukuran L', price_delta: 3000, active: true }, { id: '0a000000-0000-0000-0000-000000000002', product_id: 'p2', name: 'Extra shot', price_delta: 5000, active: true }] : [];
    case 'categories': return cats;
    case 'customers': return customers;
    case 'payments': return (q.get('sale_id') || '').endsWith('s5') ? [{ method: 'tunai', amount: 14255 }, { method: 'qris', amount: 10000 }] : [];
    case 'sales': { if (S.selisih && q.get('id')?.startsWith('eq.')) return [{ id: q.get('id').slice(3), total: 99999 }]; const st = q.get('status'); return st?.startsWith('eq.') ? sales.filter((s) => s.status === st.slice(3)) : sales; }
    case 'sale_items': return sales[0].sale_items.map((i) => ({ ...i, cost: 1800, sales: { created_at: iso(30), status: 'selesai' } }));
    case 'v_low_stock': return products.filter((p) => p.active && p.track_stock && p.stock <= p.min_stock);
    case 'cash_entries': return cash;
    case 'cash_sessions': return closed;
    case 'stock_movements': return moves;
    default: return [];
  }
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'); const p = url.pathname; let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Content-Range' };
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    const send = (code, data, headers = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', ...CORS, ...headers }); res.end(JSON.stringify(data)); };
    if (p === '/__set') { for (const [k, v] of url.searchParams) S[k] = ['role', 'sub', 'hook', 'qrst', 'absen', 'saldo', 'izin'].includes(k) ? v : k === 'sisa' ? Number(v) : v === '1'; Object.assign(biz, S.cafe ? { tax_pct: 10, service_pct: 5, address: 'Jl. Kopi No. 1, Makassar', phone: '0411-123456', receipt_footer: 'Terima kasih, sampai jumpa lagi' } : { tax_pct: 0, service_pct: 0, address: null, phone: null, receipt_footer: null }); return send(200, S); }
    if (p === '/__log') return send(200, log.splice(0));
    if (p === '/auth/v1/recover') { log.push({ auth: 'recover', body: body.slice(0, 300), query: Object.fromEntries(url.searchParams) }); return send(200, {}); }
    if (p === '/auth/v1/logout') { log.push({ auth: 'logout', scope: url.searchParams.get('scope') }); res.writeHead(204, CORS); return res.end(); }
    if (p === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      let b = {}; try { b = JSON.parse(body); } catch {}
      log.push({ auth: 'password-grant', ok: b.password === 'SandiLama123' });
      if (b.password !== 'SandiLama123') return send(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
      const e64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const at = `${e64({ alg: 'HS256', typ: 'JWT' })}.${e64({ sub: UID, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;
      return send(200, { access_token: at, token_type: 'bearer', expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: 'r2', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: iso() } });
    }
    if (p === '/auth/v1/user' && req.method === 'PUT') { let b = {}; try { b = JSON.parse(body); } catch {} log.push({ auth: 'updateUser', passwordLength: (b.password || '').length }); }
    if (p === '/auth/v1/user') return send(200, { id: UID, aud: 'authenticated', role: 'authenticated', email: 'pemilik@toko.id', app_metadata: {}, user_metadata: {}, created_at: iso() });
    if (p.startsWith('/rest/v1/rpc/')) {
      const name = p.split('/').pop(); let b = {}; try { b = JSON.parse(body || '{}'); } catch {}
      if (name === 'create_sale' && S.failNext) { S.failNext = false; log.push({ rpc: name, args: b, failed: true }); return req.socket.destroy(); }
      log.push({ rpc: name, args: b });
      if (name === 'lynk_payment' && S.hook === 'deny') return send(403, { message: 'Tidak diizinkan' });
      if (name === 'lynk_payment' && S.hook === 'err') return send(500, { message: 'boom' });
      if (name === 'lynk_payment') return send(200, { status: 'applied' });
      if (name === 'create_sale' && S.expired) return send(400, { code: 'P0001', message: 'Masa langganan berakhir. Perpanjang di menu Lainnya, Langganan. Data Anda tetap aman dan masih bisa dilihat.' });
      if (name === 'create_sale' && S.rejectSale) return send(400, { code: 'P0001', message: 'Stok tidak cukup', details: null, hint: null });
      if (name === 'bayar_saldo' && S.saldo === 'gagal') return send(400, { message: 'Saldo pelanggan kosong' });
      if (name === 'place_self_order' && S.qrerr) return send(400, { message: 'Sedang ramai, coba lagi sebentar lagi' });
      return rpc[name] ? send(200, rpc[name](b)) : send(404, { message: 'rpc ' + name });
    }
    if (p.startsWith('/rest/v1/')) {
      const name = p.split('/').pop(); const accept = req.headers['accept'] || '';
      if (req.method !== 'GET' && req.method !== 'HEAD') { log.push({ write: req.method, table: name, body: body.slice(0, 300) }); return send(201, [{ id: 'new-id' }]); }
      let rows = table(name, url.searchParams, accept);
      const idq = url.searchParams.get('id'); // PostgREST menerapkan filter id=eq.X
      if (p.endsWith('/sales') && idq === 'eq.s5') rows = [saleCafe];
      if (idq?.startsWith('eq.')) rows = rows.filter((r) => r.id === idq.slice(3));
      const h = {}; if ((req.headers['prefer'] || '').includes('count=exact')) h['Content-Range'] = `0-${Math.max(rows.length - 1, 0)}/${rows.length}`;
      if (accept.includes('pgrst.object')) return rows.length ? send(200, rows[0], h) : send(406, { message: 'no rows' });
      return send(200, rows, h);
    }
    send(404, { message: 'not found ' + p });
  });
}).listen(54321, () => console.log('mock supabase di :54321'));
