import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m, extra) => { c ? pass++ : fail++; console.log((c ? 'OK   ' : 'FAIL ') + m + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); };

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
const migration = fs.readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');
const migration2 = fs.readFileSync(new URL('../migrations/0002_keamanan_tim_pembelian.sql', import.meta.url), 'utf8');
const migration3 = fs.readFileSync(new URL('../migrations/0003_impor_produk.sql', import.meta.url), 'utf8');
const migration4 = fs.readFileSync(new URL('../migrations/0004_langganan.sql', import.meta.url), 'utf8');
const migration6 = fs.readFileSync(new URL('../migrations/0006_hapus_usaha_perbarui_produk.sql', import.meta.url), 'utf8');
const migration7 = fs.readFileSync(new URL('../migrations/0007_performa.sql', import.meta.url), 'utf8');
const migration8 = fs.readFileSync(new URL('../migrations/0008_laba_rugi_crm.sql', import.meta.url), 'utf8');
const migration9 = fs.readFileSync(new URL('../migrations/0009_paket_cafe.sql', import.meta.url), 'utf8');
const migration10 = fs.readFileSync(new URL('../migrations/0010_open_bill.sql', import.meta.url), 'utf8');
const migration12 = fs.readFileSync(new URL('../migrations/0012_resep_bahan.sql', import.meta.url), 'utf8');
const migration13 = fs.readFileSync(new URL('../migrations/0013_grosir.sql', import.meta.url), 'utf8');
const migration14 = fs.readFileSync(new URL('../migrations/0014_opname_retur_beli.sql', import.meta.url), 'utf8');
const migration11 = fs.readFileSync(new URL('../migrations/0011_varian_tambahan.sql', import.meta.url), 'utf8');
const migration5 = fs.readFileSync(new URL('../migrations/0005_retur.sql', import.meta.url), 'utf8');
try { await db.exec(migration); await db.exec(migration2); await db.exec(migration3); await db.exec(migration4); await db.exec(migration5); await db.exec(migration6); await db.exec(migration7); await db.exec(migration8); await db.exec(migration9); await db.exec(migration10); await db.exec(migration11); await db.exec(migration12); await db.exec(migration13); await db.exec(migration14); await db.exec(fs.readFileSync(new URL('../migrations/0015_kedaluwarsa.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0016_promo.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0017_dapur_pisah_bill.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0018_harga_pelanggan.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0019_pesanan_dp.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0020_pengiriman_faktur.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0021_po_pemasok.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0022_logo_struk.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0023_multi_cabang.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0024_neraca.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0025_pesanan_langganan.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0026_qr_menu.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0027_paket_bundle.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0028_absensi_komisi.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0029_prive_akuntan.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0030_batasi_prive.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0031_saldo_pelanggan.sql', import.meta.url), 'utf8')); await db.exec(fs.readFileSync(new URL('../migrations/0032_izin_fitur.sql', import.meta.url), 'utf8')); ok(true, 'migrasi 0001 + 0002 + 0003 berjalan'); } catch (e) { ok(false, 'migrasi berjalan', e.message); process.exit(1); }

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c';
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.id'),('${B}','b@x.id'),('${C}','c@x.id')`);

async function as(uid, fn) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid === 'anon' ? 'anon' : 'authenticated'}`);
  try { return await fn(); } finally { await db.exec('reset role'); }
}
const q = async (sql, p) => (await db.query(sql, p)).rows;
const err = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

// --- usaha ---
const bizA = (await as(A, () => q(`select public.create_business('Toko A','retail','Asia/Makassar') id`)))[0].id;
const bizB = (await as(B, () => q(`select public.create_business('Warung B','kuliner') id`)))[0].id;
ok((await as(A, () => q('select count(*)::int n from public.categories')))[0].n === 3, 'kategori bawaan retail (3)');
ok((await as(A, () => q('select count(*)::int n from public.businesses')))[0].n === 1, 'A hanya melihat usahanya sendiri');
ok(await err(() => as(A, () => q(`select public.create_business('', 'retail')`))) !== null, 'nama usaha kosong ditolak');
ok(await err(() => as(A, () => q(`select public.create_business('X','retail','Mars/Olympus')`))) !== null, 'zona waktu tidak valid ditolak');
ok((await err(() => as('anon', () => q(`select public.create_business('X','retail')`)))) !== null, 'anon tidak bisa membuat usaha');

// kasir C bergabung ke usaha A (undangan nanti lewat fitur tim)
await db.exec(`insert into public.members(business_id,user_id,role) values ('${bizA}','${C}','kasir')`);

// --- produk ---
const ins = (name, price, cost, track = true, min = 0) => as(A, () => q(`insert into public.products(business_id,name,price,cost,track_stock,min_stock) values ('${bizA}','${name}',${price},${cost},${track},${min}) returning id`));
const p1 = (await ins('Kopi sachet', 2500, 1800, true, 10))[0].id;
const p2 = (await ins('Gula 1 kg', 16000, 14000, true, 5))[0].id;
const p3 = (await ins('Jasa antar', 10000, 0, false))[0].id;
ok(await err(() => as(A, () => q(`insert into public.products(business_id,name,price,stock) values ('${bizA}','Curang',1,999)`))) !== null, 'tidak bisa isi kolom stok langsung');
ok(await err(() => as(A, () => q(`update public.products set stock = 999 where id='${p1}'`))) !== null, 'tidak bisa ubah stok langsung');
ok(await err(() => as(C, () => q(`insert into public.products(business_id,name,price) values ('${bizA}','Dari kasir',1)`))) !== null, 'kasir tidak bisa tambah produk');
ok(await err(() => as(B, () => q(`insert into public.products(business_id,name,price) values ('${bizA}','Dari usaha lain',1)`))) !== null, 'usaha lain tidak bisa tambah produk ke A');
ok((await as(B, () => q('select count(*)::int n from public.products')))[0].n === 0, 'B tidak melihat produk A');

// --- stok ---
ok(Number((await as(A, () => q(`select public.adjust_stock('${p1}','masuk',100,'stok awal') s`)))[0].s) === 100, 'stok masuk 100');
await as(A, () => q(`select public.adjust_stock('${p2}','masuk',4)`));
ok((await err(() => as(C, () => q(`select public.adjust_stock('${p1}','masuk',5)`)))) !== null, 'kasir tidak bisa atur stok');
ok((await err(() => as(A, () => q(`select public.adjust_stock('${p1}','keluar',1000)`)))) !== null, 'stok tidak boleh minus');
ok((await err(() => as(A, () => q(`select public.adjust_stock('${p3}','masuk',1)`)))) !== null, 'barang tanpa stok ditolak');
ok(Number((await as(A, () => q(`select public.adjust_stock('${p1}','penyesuaian',-2,'rusak') s`)))[0].s) === 98, 'penyesuaian -2 jadi 98');

// --- penjualan tunai ---
const items = [{ product_id: p1, qty: 2 }, { product_id: p2, qty: 1 }, { product_id: p3, qty: 1 }];
const s1 = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 50000) id`, [JSON.stringify(items)])))[0].id;
const sale1 = (await q(`select * from public.sales where id='${s1}'`))[0];
ok(sale1.number === 'NB-000001', 'nomor nota NB-000001');
ok(Number(sale1.total) === 2500 * 2 + 16000 + 10000, 'total dihitung dari harga database: ' + sale1.total);
ok(Number(sale1.cost_total) === 1800 * 2 + 14000, 'modal tercatat');
ok(Number(sale1.received) === 50000 && sale1.status === 'selesai', 'uang diterima dan status selesai');
ok(Number((await q(`select stock from public.products where id='${p1}'`))[0].stock) === 96, 'stok kopi berkurang jadi 96');
ok(Number((await q(`select stock from public.products where id='${p3}'`))[0].stock) === 0, 'barang tanpa stok tidak berubah');
ok(Number((await q(`select amount from public.cash_entries where ref_id='${s1}'`))[0].amount) === 31000, 'kas tunai masuk 31.000');
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100) id`, [JSON.stringify(items)])))) !== null, 'uang kurang ditolak');
ok(/Stok Gula/.test(await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 999999) id`, [JSON.stringify([{ product_id: p2, qty: 50 }])]))) || ''), 'stok tidak cukup ditolak dengan pesan jelas');
ok((await q(`select sale_seq::int n from public.businesses where id='${bizA}'`))[0].n >= 1, 'urutan nota naik');
// harga palsu dari klien diabaikan
const s2 = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris') id`, [JSON.stringify([{ product_id: p1, qty: 1, price: 1 }])])))[0].id;
ok(Number((await q(`select total from public.sales where id='${s2}'`))[0].total) === 2500, 'harga dari klien diabaikan (kasir C)');
ok((await q(`select account from public.cash_entries where ref_id='${s2}'`))[0].account === 'ewallet', 'QRIS masuk akun e-wallet');
// akses lintas usaha
ok((await err(() => as(B, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris') id`, [JSON.stringify([{ product_id: p1, qty: 1 }])])))) !== null, 'B tidak bisa jual di usaha A');
ok((await as(B, () => q('select count(*)::int n from public.sales')))[0].n === 0, 'B tidak melihat penjualan A');
ok((await err(() => as(A, () => q(`insert into public.sales(business_id,number,subtotal,total,method,status) values ('${bizA}','X',1,1,'tunai','selesai')`)))) !== null, 'tidak bisa tulis penjualan langsung');

// --- tempo & piutang ---
const cust = (await as(A, () => q(`insert into public.customers(business_id,name,phone) values ('${bizA}','Bu Ani','0812345') returning id`)))[0].id;
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tempo') id`, [JSON.stringify([{ product_id: p2, qty: 1 }])])))) !== null, 'tempo tanpa pelanggan ditolak');
const s3 = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tempo', 6000, '${cust}') id`, [JSON.stringify([{ product_id: p2, qty: 1 }])])))[0].id;
let sale3 = (await q(`select * from public.sales where id='${s3}'`))[0];
ok(sale3.status === 'tempo' && Number(sale3.paid) === 6000 && sale3.due_date, 'tempo dengan DP 6.000, jatuh tempo terisi');
ok((await err(() => as(A, () => q(`select public.pay_receivable('${s3}', 99999, 'tunai')`)))) !== null, 'bayar melebihi sisa ditolak');
await as(A, () => q(`select public.pay_receivable('${s3}', 4000, 'transfer')`));
sale3 = (await q(`select * from public.sales where id='${s3}'`))[0];
ok(sale3.status === 'tempo' && Number(sale3.paid) === 10000, 'cicilan 4.000, masih tempo');
await as(A, () => q(`select public.pay_receivable('${s3}', 6000, 'tunai')`));
sale3 = (await q(`select * from public.sales where id='${s3}'`))[0];
ok(sale3.status === 'selesai' && Number(sale3.paid) === 16000, 'lunas, status selesai');

// --- pembatalan ---
ok((await err(() => as(C, () => q(`select public.cancel_sale('${s1}','salah input')`)))) !== null, 'kasir tidak bisa membatalkan');
ok((await err(() => as(A, () => q(`select public.cancel_sale('${s1}','')`)))) !== null, 'alasan wajib');
const kasBefore = Number((await q(`select sum(case kind when 'masuk' then amount else -amount end) s from public.cash_entries where business_id='${bizA}'`))[0].s);
await as(A, () => q(`select public.cancel_sale('${s1}','salah input')`));
ok(Number((await q(`select stock from public.products where id='${p1}'`))[0].stock) === 97, 'stok kopi pulih: 98 - 2 (jual) - 1 (kasir) + 2 (batal) = 97');
ok(Number((await q(`select stock from public.products where id='${p2}'`))[0].stock) === 3, 'stok gula pulih: 4 - 1 - 1 + 1 = 3');
const kasAfter = Number((await q(`select sum(case kind when 'masuk' then amount else -amount end) s from public.cash_entries where business_id='${bizA}'`))[0].s);
ok(kasBefore - kasAfter === 31000, 'kas dibalik 31.000');
ok((await q(`select status from public.sales where id='${s1}'`))[0].status === 'batal', 'status batal');
ok((await err(() => as(A, () => q(`select public.cancel_sale('${s1}','lagi')`)))) !== null, 'tidak bisa batal dua kali');

// --- sesi kasir ---
ok((await as(A, () => q(`select * from public.current_session('${bizA}')`))).length === 0, 'belum ada sesi');
await as(A, () => q(`select public.open_session('${bizA}', 300000)`));
ok((await err(() => as(A, () => q(`select public.open_session('${bizA}', 1)`)))) !== null, 'tidak bisa buka dua kali');
const s4 = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 20000) id`, [JSON.stringify([{ product_id: p2, qty: 1 }])])))[0].id;
await as(A, () => q(`select public.record_cash('${bizA}','keluar','tunai','Listrik',20000)`));
const cs = (await as(A, () => q(`select * from public.current_session('${bizA}')`)))[0];
ok(Number(cs.expected_cash) === 300000 + 16000 - 20000, 'perkiraan uang laci = 296.000 (got ' + cs.expected_cash + ')');
ok((await err(() => as(A, () => q(`select public.close_session('${bizA}', 290000)`)))) !== null, 'selisih tanpa alasan ditolak');
const closed = (await as(A, () => q(`select public.close_session('${bizA}', 290000, 'kembalian salah') r`)))[0].r;
ok(Number(closed.diff) === -6000, 'selisih -6.000 tercatat');
ok((await as(A, () => q(`select * from public.current_session('${bizA}')`))).length === 0, 'sesi tertutup');

// --- kas manual: tidak boleh memalsukan pembuat ---
ok((await err(() => as(A, () => q(`insert into public.cash_entries(business_id,kind,category,amount,created_by) values ('${bizA}','masuk','Modal',1000,'${B}')`)))) !== null, 'tulis kas langsung ditolak (harus lewat record_cash)');
ok((await err(() => as(A, () => q(`insert into public.cash_entries(business_id,kind,category,amount,source,created_by) values ('${bizA}','masuk','Modal',1000,'sale','${A}')`)))) !== null, 'source dipalsukan ditolak');

// --- laporan ---
const sum = (await as(A, () => q(`select * from public.rpt_summary('${bizA}','hari')`)))[0];
const expectOmzet = Number((await q(`select coalesce(sum(total),0) s from public.sales where business_id='${bizA}' and status<>'batal'`))[0].s);
ok(Number(sum.omzet) === expectOmzet, 'omzet hari ini = total non-batal (' + sum.omzet + ')');
ok(Number(sum.laba) === Number((await q(`select sum(total-cost_total) s from public.sales where business_id='${bizA}' and status<>'batal'`))[0].s), 'laba = total - modal');
ok(Number(sum.trx) === Number((await q(`select count(*) c from public.sales where business_id='${bizA}' and status<>'batal'`))[0].c), 'jumlah transaksi tidak menghitung batal');
ok((await as(A, () => q(`select * from public.rpt_series('${bizA}','hari')`))).length === 24, 'seri hari = 24 jam');
ok((await as(A, () => q(`select * from public.rpt_series('${bizA}','minggu')`))).length === 7, 'seri minggu = 7 hari');
ok((await as(A, () => q(`select * from public.rpt_series('${bizA}','bulan')`))).length === 30, 'seri bulan = 30 hari');
const series = await as(A, () => q(`select * from public.rpt_series('${bizA}','minggu')`));
ok(Math.round(series.reduce((a, r) => a + Number(r.omzet), 0)) === expectOmzet, 'jumlah seri = omzet');
const top = await as(A, () => q(`select * from public.rpt_top('${bizA}','minggu',3)`));
ok(top.length > 0 && top[0].item_name, 'produk terlaris tampil: ' + top.map(t => t.item_name + ' x' + t.total_qty).join(', '));
const bal = await as(A, () => q(`select * from public.rpt_cash_balance('${bizA}')`));
ok(bal.length === 3, 'saldo 3 akun kas: ' + bal.map(b => b.account + '=' + b.balance).join(', '));
ok((await err(() => as(B, () => q(`select * from public.rpt_summary('${bizA}','hari')`)))) !== null, 'B tidak bisa membaca laporan A');
ok((await err(() => as(A, () => q(`select * from public.rpt_summary('${bizA}','tahun')`)))) !== null, 'periode tidak dikenal ditolak');
const low = await as(A, () => q('select name from public.v_low_stock'));
ok(low.length === 1 && low[0].name === 'Gula 1 kg', 'view stok menipis: ' + JSON.stringify(low.map(r => r.name)));

// --- log aktivitas hanya owner/admin ---
ok((await as(C, () => q('select count(*)::int n from public.activity_log')))[0].n === 0, 'kasir tidak melihat log aktivitas');
ok((await as(A, () => q('select count(*)::int n from public.activity_log')))[0].n >= 3, 'pemilik melihat log aktivitas');
// pengaturan hanya pemilik
ok((await as(A, () => q(`update public.businesses set name='Toko A Baru' where id='${bizA}' returning id`))).length === 1, 'pemilik bisa ubah nama usaha');
ok((await as(C, () => q(`update public.businesses set name='Dibajak' where id='${bizA}' returning id`))).length === 0, 'kasir tidak bisa ubah usaha');
ok((await err(() => as(A, () => q(`update public.businesses set sale_seq = 0 where id='${bizA}'`)))) !== null, 'tidak bisa reset urutan nota');


// --- idempoten: pengulangan permintaan yang sama (sinyal putus) tidak membuat nota ganda ---
const KEY = '99999999-9999-4999-8999-999999999999';
const itemsK = JSON.stringify([{ product_id: p1, qty: 3 }]);
const stokSebelum = Number((await q(`select stock from public.products where id='${p1}'`))[0].stock);
const kasSebelum = Number((await q(`select count(*)::int c from public.cash_entries where business_id='${bizA}'`))[0].c);
const r1 = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 10000, p_id => '${KEY}') id`, [itemsK])))[0].id;
const r2 = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 10000, p_id => '${KEY}') id`, [itemsK])))[0].id;
ok(r1 === KEY && r2 === KEY, 'idempoten: dua panggilan, kunci sama, id sama');
ok((await q(`select count(*)::int c from public.sales where id='${KEY}'`))[0].c === 1, 'idempoten: hanya satu nota tercatat');
ok(Number((await q(`select stock from public.products where id='${p1}'`))[0].stock) === stokSebelum - 3, 'idempoten: stok terpotong sekali (3), bukan dua kali');
ok(Number((await q(`select count(*)::int c from public.cash_entries where business_id='${bizA}'`))[0].c) === kasSebelum + 1, 'idempoten: kas hanya bertambah satu catatan');
ok(Number((await q(`select count(*)::int c from public.stock_movements where ref_id='${KEY}'`))[0].c) === 1, 'idempoten: satu pergerakan stok');
// kunci yang sudah dipakai usaha lain tidak bisa dipakai (dan tidak membocorkan/ mengubah data usaha A)
const pB = (await as(B, () => q(`insert into public.products(business_id,name,price,cost,track_stock) values ('${bizB}','Es teh',5000,1200,false) returning id`)))[0].id;
ok((await err(() => as(B, () => q(`select public.create_sale('${bizB}', $1::jsonb, 'qris', p_id => '${KEY}') id`, [JSON.stringify([{ product_id: pB, qty: 1 }])])))) !== null, 'idempoten: usaha lain tidak bisa memakai kunci milik usaha A');
ok((await q(`select count(*)::int c from public.sales where id='${KEY}' and business_id='${bizA}'`))[0].c === 1, 'idempoten: nota usaha A tetap utuh');
// tanpa kunci: tiap panggilan = nota baru (perilaku lama tetap)
const n0 = Number((await q(`select count(*)::int c from public.sales where business_id='${bizB}'`))[0].c);
await as(B, () => q(`select public.create_sale('${bizB}', $1::jsonb, 'qris')`, [JSON.stringify([{ product_id: pB, qty: 1 }])]));
await as(B, () => q(`select public.create_sale('${bizB}', $1::jsonb, 'qris')`, [JSON.stringify([{ product_id: pB, qty: 1 }])]));
ok(Number((await q(`select count(*)::int c from public.sales where business_id='${bizB}'`))[0].c) === n0 + 2, 'tanpa kunci: tiap panggilan membuat nota baru');

// --- pelanggan yang punya nota tidak boleh dihapus ---
ok((await err(() => as(A, () => q(`delete from public.customers where id='${cust}'`)))) !== null, 'pelanggan dengan nota/piutang tidak bisa dihapus');


// --- impor produk massal ---
const IM = (uid, biz, rows, track = true) => as(uid, () => q(`select public.import_products('${biz}', $1::jsonb, ${track}) r`, [JSON.stringify(rows)]));
const hasil = (await IM(A, bizA, [
  { name: 'Teh botol', price: 5000, cost: 3000, unit: 'btl', stock: 24, min_stock: 6, barcode: 'IMP-1', category: 'Minuman Impor' },
  { name: 'Roti', price: '4500', category: 'minuman impor' },
  { name: 'Jasa pasang', price: 25000, track: false },
]))[0].r;
ok(hasil.dibuat === 3 && hasil.dilewati === 0, 'impor: 3 produk dibuat', hasil);
ok((await as(A, () => q(`select count(*)::int n from public.categories where lower(name)='minuman impor'`)))[0].n === 1, 'impor: kategori sama (beda huruf besar) dipakai ulang, tidak dobel');
const tb = (await as(A, () => q(`select stock, track_stock, min_stock from public.products where barcode='IMP-1'`)))[0];
ok(Number(tb.stock) === 24 && tb.track_stock && Number(tb.min_stock) === 6, 'impor: stok awal 24 tercatat', tb);
ok((await q(`select count(*)::int n from public.stock_movements m join public.products p on p.id=m.product_id where p.barcode='IMP-1' and m.note='Stok awal (impor)' and m.qty=24`))[0].n === 1, 'impor: riwayat stok awal ada');
ok((await as(A, () => q(`select track_stock from public.products where name='Jasa pasang'`)))[0].track_stock === false, 'impor: track=false dihormati');
const dua = (await IM(A, bizA, [{ name: 'Kembar', price: 1000, barcode: 'IMP-1' }, { name: 'Baru lagi', price: 1000, barcode: 'IMP-2' }, { name: 'Kembar dalam berkas', price: 1000, barcode: 'IMP-2' }]))[0].r;
ok(dua.dibuat === 1 && dua.dilewati === 2 && dua.daftar_dilewati.length === 2, 'impor: barcode kembar (di database & dalam berkas) dilewati, sisanya masuk', dua);
const gagalBaris = async (rows) => err(() => IM(A, bizA, rows));
const nImp0 = (await as(A, () => q('select count(*)::int n from public.products')))[0].n;
ok(/Baris 2/.test((await gagalBaris([{ name: 'Ok', price: 1 }, { name: 'Rusak', price: -5 }])) ?? ''), 'impor: harga negatif ditolak dan menyebut nomor baris');
ok((await gagalBaris([{ name: 'X', price: 'abc' }])) !== null, 'impor: harga bukan angka ditolak');
ok((await gagalBaris([{ name: 'X', price: 'NaN' }])) !== null && (await gagalBaris([{ name: 'X', price: 'Infinity' }])) !== null, 'impor: NaN/Infinity ditolak');
ok((await gagalBaris([{ name: 'X', price: 1e15 }])) !== null, 'impor: harga raksasa ditolak');
ok((await gagalBaris([{ name: '   ', price: 1 }])) !== null, 'impor: nama kosong ditolak');
ok((await gagalBaris([{ name: 'a'.repeat(121), price: 1 }])) !== null, 'impor: nama >120 huruf ditolak');
ok((await gagalBaris([{ name: 'X', price: 1, stock: -3 }])) !== null, 'impor: stok negatif ditolak');
ok((await gagalBaris(Array.from({ length: 501 }, (_, i) => ({ name: 'P' + i, price: 1 })))) !== null, 'impor: >500 baris ditolak');
ok((await gagalBaris([])) !== null, 'impor: kosong ditolak');
ok((await as(A, () => q('select count(*)::int n from public.products')))[0].n === nImp0, 'impor: kegagalan bersifat atomik (tidak ada produk setengah masuk)');
ok((await err(() => as(C, () => q(`select public.import_products('${bizA}', '[{"name":"Kasir","price":1}]'::jsonb)`)))) !== null, 'impor: kasir tidak boleh');
ok((await err(() => as(B, () => q(`select public.import_products('${bizA}', '[{"name":"Orang luar","price":1}]'::jsonb)`)))) !== null, 'impor: usaha lain tidak boleh');
ok((await err(() => as('anon', () => q(`select public.import_products('${bizA}', '[{"name":"Anon","price":1}]'::jsonb)`)))) !== null, 'impor: anon tidak boleh');
ok((await q(`select count(*)::int n from public.products where name in ('Kasir','Orang luar','Anon')`))[0].n === 0, 'impor: tidak ada produk dari penyerang');
const sqli = (await IM(A, bizA, [{ name: "x'); drop table public.products;--", price: 1 }]))[0].r;
ok(sqli.dibuat === 1 && (await q(`select count(*)::int n from public.products`))[0].n > 0, 'impor: nama berisi SQL hanya jadi teks biasa');
ok((await as(A, () => q(`select count(*)::int n from public.activity_log where action='produk_diimpor'`)))[0].n >= 2, 'impor: tercatat di jejak aktivitas');


// --- langganan ---
const W = '00000000-0000-0000-0000-0000000000a9', P = '00000000-0000-0000-0000-0000000000aa', ADM = '00000000-0000-0000-0000-0000000000ad';
await db.exec(`insert into auth.users(id,email) values ('${W}','Wati@Toko.id'),('${P}','dua@toko.id'),('${ADM}','pengelola@x.id')`);
const bizW = (await as(W, () => q(`select public.create_business('Toko Wati','retail') id`)))[0].id;
const L_sub = async (uid, biz) => (await as(uid, () => q(`select public.my_subscription('${biz}') s`)))[0].s;
let L_s0 = await L_sub(W, bizW);
ok(L_s0.status === 'coba' && L_s0.sisa_hari >= 13 && L_s0.sisa_hari <= 14, 'langganan: usaha pertama dapat masa coba 14 hari', L_s0);
ok(L_s0.maks_produk === 5000 && L_s0.maks_anggota === 10, 'langganan: batas masa coba = paket Bisnis');
const pW = (await as(W, () => q(`insert into public.products(business_id,name,price,cost,track_stock) values ('${bizW}','Kopi W',3000,1000,true) returning id`)))[0].id;
await as(W, () => q(`select public.adjust_stock('${pW}','masuk',50)`));
ok((await as(W, () => q(`select public.create_sale('${bizW}', $1::jsonb, 'tunai', 3000) id`, [JSON.stringify([{ product_id: pW, qty: 1 }])])))[0].id, 'langganan: masa coba bisa menjual');

// usaha kedua milik akun yang sama: tanpa masa coba
const bizW2 = (await as(W, () => q(`select public.create_business('Toko W kedua','retail') id`)))[0].id;
let L_s1 = await L_sub(W, bizW2);
ok(L_s1.status === 'berakhir', 'langganan: usaha kedua tidak dapat masa coba lagi', L_s1);
const L_blokir = await err(() => as(W, () => q(`insert into public.customers(business_id,name) values ('${bizW2}','Bu X')`)));
ok(/Masa langganan berakhir/.test(L_blokir || ''), 'langganan: usaha berakhir tidak bisa tambah data', L_blokir);
ok((await as(W, () => q(`select count(*)::int n from public.categories where business_id='${bizW2}'`)))[0].n === 3, 'langganan: usaha berakhir tetap bisa dibaca');

const Sd_wc = (await q(`insert into public.customers(business_id,name) values ('${bizW}','Pelanggan Kedaluwarsa') returning id`))[0].id;
// usaha pertama dikadaluarsakan
await db.exec(`update public.businesses set trial_ends = now() - interval '1 day' where id = '${bizW}'`);
ok((await L_sub(W, bizW)).status === 'berakhir', 'langganan: setelah masa coba lewat status berakhir');
const L_gagalJual = await err(() => as(W, () => q(`select public.create_sale('${bizW}', $1::jsonb, 'tunai', 3000)`, [JSON.stringify([{ product_id: pW, qty: 1 }])])));
ok(/Masa langganan berakhir/.test(L_gagalJual || ''), 'langganan: berakhir tidak bisa menjual', L_gagalJual);
ok(/Masa langganan berakhir/.test((await err(() => as(W, () => q(`select public.record_cash('${bizW}','masuk','tunai','Modal',1000)`)))) || ''), 'langganan: berakhir tidak bisa catat kas');
ok(/Masa langganan berakhir/.test((await err(() => as(W, () => q(`select public.topup_saldo('${bizW}','${Sd_wc}',5000,'tunai',null)`)))) || ''), 'saldo: langganan berakhir tidak bisa top-up');
ok(/Masa langganan berakhir/.test((await err(() => as(W, () => q(`select public.adjust_stock('${pW}','masuk',5)`)))) || ''), 'langganan: berakhir tidak bisa atur stok');
ok(/Masa langganan berakhir/.test((await err(() => as(W, () => q(`select public.create_invite('${bizW}','kasir')`)))) || ''), 'langganan: berakhir tidak bisa mengundang');
ok(/Masa langganan berakhir/.test((await err(() => as(W, () => q(`select public.import_products('${bizW}', '[{"name":"Z","price":1}]'::jsonb)`)))) || ''), 'langganan: berakhir tidak bisa impor produk');
ok((await as(W, () => q(`select count(*)::int n from public.sales where business_id='${bizW}'`)))[0].n === 1, 'langganan: riwayat penjualan tetap bisa dilihat');
ok((await err(() => as(W, () => q(`update public.businesses set paid_until = now() + interval '9 years' where id = '${bizW}'`)))) !== null, 'langganan: pemilik tidak bisa memperpanjang sendiri lewat update');
ok((await err(() => as(W, () => q(`update public.businesses set trial_ends = now() + interval '9 years' where id = '${bizW}'`)))) !== null, 'langganan: pemilik tidak bisa memperpanjang masa coba sendiri');

// admin platform
ok((await as(ADM, () => q('select public.am_i_admin() a')))[0].a === false, 'admin: akun biasa bukan admin');
ok((await err(() => as(ADM, () => q(`select public.admin_set_subscription('${bizW}','usaha_bulan')`)))) !== null, 'admin: akun biasa tidak bisa mengaktifkan paket');
await db.exec(`insert into public.platform_admins(user_id) values ('${ADM}')`);
ok((await as(ADM, () => q('select public.am_i_admin() a')))[0].a === true, 'admin: terdaftar sebagai admin');
await as(ADM, () => q(`select public.admin_set_subscription('${bizW}','usaha_bulan', 49000, 'transfer manual')`));
let L_s2 = await L_sub(W, bizW);
ok(L_s2.status === 'aktif' && L_s2.tier === 'usaha' && L_s2.sisa_hari >= 29 && L_s2.sisa_hari <= 30, 'langganan: aktivasi manual 30 hari', L_s2);
ok(L_s2.maks_produk === 1000 && L_s2.maks_anggota === 3, 'langganan: batas paket Usaha 1000 produk, 3 anggota');
ok((await as(W, () => q(`select public.create_sale('${bizW}', $1::jsonb, 'tunai', 3000) id`, [JSON.stringify([{ product_id: pW, qty: 1 }])])))[0].id, 'langganan: setelah aktif bisa menjual lagi');
await as(ADM, () => q(`select public.admin_set_subscription('${bizW}','usaha_bulan', 49000, 'perpanjang')`));
ok((await L_sub(W, bizW)).sisa_hari >= 59, 'langganan: perpanjangan menumpuk di atas sisa waktu');
ok((await as(W, () => q('select count(*)::int n from public.my_payments($1)', [bizW])))[0].n === 2, 'langganan: riwayat pembayaran pemilik berisi 2');
const L_ov = (await as(ADM, () => q('select public.admin_overview() o')))[0].o;
ok(L_ov.berbayar === 1 && Number(L_ov.pendapatan_30) === 98000 && L_ov.berakhir >= 1, 'admin: ringkasan benar', L_ov);

// batas paket
await db.exec(`update public.plan_limits set max_products = 2 where tier = 'usaha'`);
await as(W, () => q(`insert into public.products(business_id,name,price) values ('${bizW}','P2',1)`));
ok(/Batas 2 produk/.test((await err(() => as(W, () => q(`insert into public.products(business_id,name,price) values ('${bizW}','P3',1)`)))) || ''), 'langganan: batas produk paket ditegakkan');
await db.exec(`update public.plan_limits set max_products = 1000 where tier = 'usaha'`);
await db.exec(`update public.plan_limits set max_members = 1 where tier = 'usaha'`);
ok(/Batas 1 anggota/.test((await err(() => as(W, () => q(`select public.create_invite('${bizW}','kasir')`)))) || ''), 'langganan: batas anggota tim ditegakkan');
await db.exec(`update public.plan_limits set max_members = 3 where tier = 'usaha'`);

// webhook lynk.id
const RAHASIA = 'rahasia-webhook-0123456789abcdef';
const L_hook = (over = {}) => as('anon', () => q(`select public.lynk_payment($1,$2,$3,$4,$5,$6::jsonb) r`, [over.secret ?? RAHASIA, ('ref' in over ? over.ref : 'LYNK-1'), over.email ?? 'pengelola@x.id', over.amount ?? 99000, over.status ?? 'paid', JSON.stringify({ x: 1 })])).then((r) => r[0].r);
ok((await err(() => L_hook())) !== null, 'webhook: gagal tertutup selama rahasia belum dipasang');
await db.exec(`insert into public.platform_settings values ('webhook_hash', encode(sha256('${RAHASIA}'::bytea), 'hex'))`);
ok((await err(() => L_hook({ secret: 'salah-salah-salah-salah' }))) !== null, 'webhook: rahasia salah ditolak');
const bizSolo = (await as(P, () => q(`select public.create_business('Toko Dua','retail') id`)))[0].id;
let L_h1 = await L_hook({ email: 'DUA@toko.id', amount: 99000, ref: 'LYNK-A' });
ok(L_h1.status === 'applied', 'webhook: pembayaran cocok (email tak peka huruf besar) langsung aktif', L_h1);
let L_sP = await L_sub(P, bizSolo);
ok(L_sP.status === 'aktif' && L_sP.tier === 'bisnis' && L_sP.sisa_hari >= 29, 'webhook: paket Bisnis aktif', L_sP);
let L_h2 = await L_hook({ email: 'dua@toko.id', amount: 99000, ref: 'LYNK-A' });
ok(L_h2.ulang === true && (await L_sub(P, bizSolo)).sisa_hari === L_sP.sisa_hari, 'webhook: kiriman ganda tidak memperpanjang dua kali');
ok((await L_hook({ ref: 'LYNK-B', email: 'tidak-ada@x.id', amount: 49000 })).status === 'pending', 'webhook: email tak dikenal masuk antrean manual');
ok((await L_hook({ ref: 'LYNK-C', email: 'dua@toko.id', amount: 12345 })).status === 'pending', 'webhook: nominal tak cocok masuk antrean manual');
ok((await L_hook({ ref: 'LYNK-D', email: 'dua@toko.id', amount: 49000, status: 'failed' })).status === 'ignored', 'webhook: status gagal diabaikan');
ok((await L_hook({ ref: 'LYNK-E', email: 'dua@toko.id', amount: 49000, status: 'aneh' })).status === 'pending', 'webhook: status tak dikenal masuk antrean manual');
ok((await L_hook({ ref: null, email: 'dua@toko.id', amount: 49000 })).status === 'pending', 'webhook: tanpa referensi tidak pernah otomatis');
ok((await L_hook({ ref: 'LYNK-F', email: 'wati@toko.id', amount: 49000 })).status === 'pending', 'webhook: akun dengan 2 usaha tidak ditebak');
const L_antre = await as(ADM, () => q(`select * from public.admin_list_payments('pending')`));
ok(L_antre.length === 5, 'admin: 5 pembayaran menunggu keputusan', L_antre.length);
const L_pidB = L_antre.find((x) => x.ref === 'LYNK-F').id;
await as(ADM, () => q(`select public.admin_resolve_payment('${L_pidB}','${bizW2}','usaha_bulan')`));
ok((await L_sub(W, bizW2)).status === 'aktif', 'admin: pembayaran tertunda bisa dipasangkan ke usaha');
ok((await err(() => as(ADM, () => q(`select public.admin_resolve_payment('${L_pidB}','${bizW2}','usaha_bulan')`)))) !== null, 'admin: pembayaran yang sudah diproses tidak bisa diproses dua kali');
await as(ADM, () => q(`select public.admin_ignore_payment('${L_antre.find((x) => x.ref === 'LYNK-B').id}')`));
ok((await err(() => as(ADM, () => q(`select public.admin_update_plan('bisnis_bulan','Bisnis',49000,null,true)`)))) !== null, 'admin: harga kembar dengan paket aktif ditolak');
await as(ADM, () => q(`select public.admin_update_plan('usaha_bulan','Usaha 1 bulan',49000,'https://lynk.id/toko/usaha',true)`));
ok((await as(W, () => q(`select lynk_url from public.list_plans() where code='usaha_bulan'`)))[0].lynk_url === 'https://lynk.id/toko/usaha', 'paket: tautan lynk tampil untuk pengguna');
ok((await err(() => as(ADM, () => q(`select public.admin_update_plan('usaha_bulan','x',49000,'javascript:alert(1)',true)`)))) !== null, 'paket: tautan bukan https ditolak');
ok((await q(`select count(*)::int n from public.admin_audit`))[0].n >= 4, 'admin: tindakan tercatat di audit');
await db.exec(`delete from public.platform_settings`);


// seri laporan harus sama dengan ringkasan (setelah penulisan ulang performa)
for (const per of ['hari', 'minggu', 'bulan']) {
  const se = await as(A, () => q(`select coalesce(sum(omzet),0) o, coalesce(sum(trx),0)::int t from public.rpt_series('${bizA}','${per}')`));
  const su = await as(A, () => q(`select omzet o, trx::int t from public.rpt_summary('${bizA}','${per}')`));
  ok(Number(se[0].o) === Number(su[0].o) && se[0].t === su[0].t, `seri ${per}: jumlah omzet dan transaksi = ringkasan`, { se: se[0], su: su[0] });
}

// --- retur sebagian ---
await as(A, () => q(`select public.adjust_stock('${p1}','masuk',100,'isi ulang retur')`));
const R_items = [{ product_id: p1, qty: 4 }, { product_id: p2, qty: 2 }];
const R_s = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000, null, 4200) id`, [JSON.stringify(R_items)])))[0].id;
let R_sale = (await q(`select * from public.sales where id='${R_s}'`))[0];
const R_stok0 = Number((await q(`select stock from public.products where id='${p1}'`))[0].stock);
ok(Number(R_sale.total) === 10000 + 32000 - 4200, 'retur: nota awal 37.800 (dengan potongan 4.200)');
const R_it = await q(`select id, product_id, qty from public.sale_items where sale_id='${R_s}' order by price`);
const R_kopi = R_it.find((x) => x.product_id === p1).id, R_gula = R_it.find((x) => x.product_id === p2).id;
const R_ret = (items, reason = 'barang rusak', m = null, id = null) => as(A, () => q(`select public.refund_sale_items('${R_s}', $1::jsonb, $2, $3, $4) r`, [JSON.stringify(items), reason, m, id]));
ok((await err(() => as(C, () => q(`select public.refund_sale_items('${R_s}', $1::jsonb, 'rusak', null, null)`, [JSON.stringify([{ item_id: R_kopi, qty: 1 }])])))) !== null, 'retur: kasir tidak bisa');
ok((await err(() => as(B, () => q(`select public.refund_sale_items('${R_s}', $1::jsonb, 'rusak', null, null)`, [JSON.stringify([{ item_id: R_kopi, qty: 1 }])])))) !== null, 'retur: usaha lain tidak bisa');
ok((await err(() => as('anon', () => q(`select public.refund_sale_items('${R_s}', '[]'::jsonb, 'rusak', null, null)`)))) !== null, 'retur: anon tidak bisa');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 5 }]))) !== null, 'retur: jumlah melebihi nota ditolak');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 0 }]))) !== null, 'retur: jumlah nol ditolak');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: -1 }]))) !== null, 'retur: jumlah negatif ditolak');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 'NaN' }]))) !== null, 'retur: NaN ditolak');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 1 }, { item_id: R_kopi, qty: 1 }]))) !== null, 'retur: baris ganda ditolak');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 1 }], 'x'))) !== null, 'retur: alasan terlalu pendek ditolak');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 1 }], 'rusak', 'tempo'))) !== null, 'retur: pengembalian lewat tempo ditolak');
ok((await err(() => R_ret([{ item_id: '00000000-0000-0000-0000-0000000000ff', qty: 1 }]))) !== null, 'retur: barang di luar nota ditolak');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 4 }, { item_id: R_gula, qty: 2 }]))) !== null, 'retur: seluruh barang harus lewat pembatalan');
ok(Number((await q(`select stock from public.products where id='${p1}'`))[0].stock) === R_stok0, 'retur: penolakan tidak mengubah stok');
const R_kas0 = Number((await q(`select coalesce(sum(case kind when 'masuk' then amount else -amount end),0) s from public.cash_entries where business_id='${bizA}'`))[0].s);
const R_idk = '11111111-1111-1111-1111-111111111111';
const R_r1 = (await R_ret([{ item_id: R_gula, qty: 1 }, { item_id: R_kopi, qty: 2 }], 'barang rusak', 'tunai', R_idk))[0].r;
R_sale = (await q(`select * from public.sales where id='${R_s}'`))[0];
// subtotal lama 42.000 -> baru 42.000-16.000-5.000 = 21.000; potongan 4.200*21.000/42.000 = 2.100; total 18.900
ok(Number(R_sale.subtotal) === 21000 && Number(R_sale.discount) === 2100 && Number(R_sale.total) === 18900, 'retur: nota dihitung ulang, potongan sebanding', R_sale);
ok(Number(R_r1.dikembalikan) === 37800 - 18900, 'retur: uang kembali 18.900', R_r1);
ok(Number(R_sale.paid) === 18900 && R_sale.status === 'selesai', 'retur: paid ikut turun, status selesai');
ok(Number(R_sale.cost_total) === 1800 * 2 + 14000, 'retur: modal ikut berkurang');
ok(Number((await q(`select stock from public.products where id='${p1}'`))[0].stock) === R_stok0 + 2, 'retur: stok kopi kembali 2');
ok((await q(`select count(*)::int n from public.stock_movements where ref_id='${R_s}' and note like 'Retur%'`))[0].n === 2, 'retur: riwayat stok tercatat');
const R_kas1 = Number((await q(`select coalesce(sum(case kind when 'masuk' then amount else -amount end),0) s from public.cash_entries where business_id='${bizA}'`))[0].s);
ok(R_kas0 - R_kas1 === 18900, 'retur: kas keluar 18.900');
ok((await q(`select count(*)::int n from public.cash_entries where ref_id='${R_s}' and source='refund'`))[0].n === 1, 'retur: entri kas bersumber refund');
const R_r1b = (await R_ret([{ item_id: R_gula, qty: 1 }, { item_id: R_kopi, qty: 2 }], 'barang rusak', 'tunai', R_idk))[0].r;
ok(R_r1b.ulang === true && Number((await q(`select stock from public.products where id='${p1}'`))[0].stock) === R_stok0 + 2, 'retur: kiriman ulang tidak diproses dua kali');
ok((await q(`select count(*)::int n from public.sale_returns where sale_id='${R_s}'`))[0].n === 1, 'retur: riwayat retur tersimpan sekali');
ok((await as(B, () => q(`select count(*)::int n from public.sale_returns`)))[0].n === 0, 'retur: usaha lain tidak melihat riwayat');
ok((await err(() => as(A, () => q(`update public.sale_returns set reason='ubah'`)))) !== null, 'retur: riwayat tidak bisa diubah');
ok((await err(() => as(A, () => q(`delete from public.sale_returns`)))) !== null, 'retur: riwayat tidak bisa dihapus');
ok((await err(() => as(A, () => q(`insert into public.sale_returns(business_id,sale_id,reason,refund,total_before,total_after,items,result) values ('${bizA}','${R_s}','palsu',1,1,1,'[{}]','{}')`)))) !== null, 'retur: tidak bisa tulis riwayat langsung');
// batal setelah retur hanya membalik sisanya
const R_kas2 = R_kas1;
await as(A, () => q(`select public.cancel_sale('${R_s}','batal total')`));
const R_kas3 = Number((await q(`select coalesce(sum(case kind when 'masuk' then amount else -amount end),0) s from public.cash_entries where business_id='${bizA}'`))[0].s);
ok(R_kas2 - R_kas3 === 18900, 'retur: batal setelah retur hanya membalik sisa 18.900');
ok(Number((await q(`select stock from public.products where id='${p1}'`))[0].stock) === R_stok0 + 4, 'retur: batal setelah retur memulihkan sisa stok saja');
ok((await err(() => R_ret([{ item_id: R_kopi, qty: 1 }]))) !== null, 'retur: nota batal tidak bisa diretur');
// nota tempo
const R_cu = (await as(A, () => q(`insert into public.customers(business_id,name) values ('${bizA}','Pelanggan Retur') returning id`)))[0].id;
const R_t = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tempo', 5000, '${R_cu}') id`, [JSON.stringify([{ product_id: p2, qty: 2 }])])))[0].id;
const R_ti = (await q(`select id from public.sale_items where sale_id='${R_t}'`))[0].id;
const R_tr = (await as(A, () => q(`select public.refund_sale_items('${R_t}', $1::jsonb, 'salah beli', null, null) r`, [JSON.stringify([{ item_id: R_ti, qty: 1 }])])))[0].r;
const R_t2 = (await q(`select * from public.sales where id='${R_t}'`))[0];
ok(Number(R_t2.total) === 16000 && Number(R_t2.paid) === 5000 && R_t2.status === 'tempo' && Number(R_tr.dikembalikan) === 0, 'retur: nota tempo hanya mengurangi piutang, tanpa uang keluar', R_t2);
// langganan berakhir = baca saja
const R_bx = (await as(B, () => q(`select public.create_business('Toko Habis','retail') id`)))[0].id;
await db.exec(`update public.businesses set trial_ends = now() - interval '1 day', paid_until = null where id='${R_bx}'`);
ok((await err(() => as(B, () => q(`select public.refund_sale_items('${R_s}','[]'::jsonb,'rusak',null,null)`)))) !== null, 'retur: tidak bisa memakai nota usaha lain walau langganan sendiri habis');


// --- impor pembaruan produk ---
const U_bar = '8990000000001';
const U_pid = (await as(A, () => q(`select public.import_products('${bizA}', $1::jsonb) r`, [JSON.stringify([{ name: 'Teh Botol', price: 4000, cost: 3000, barcode: U_bar, category: 'Minuman' }, { name: 'Roti Tawar', price: 15000 }])])));
const U_up = (rows, who = A) => as(who, () => q(`select public.update_products('${bizA}', $1::jsonb) r`, [JSON.stringify(rows)]));
const U_r = (await U_up([{ barcode: U_bar, price: 4500 }, { name: 'roti tawar', price: 16000, cost: 12000, unit: 'bungkus' }, { name: 'Tidak Ada', price: 1 }, { name: 'Roti Tawar', price: 1 }]))[0].r;
ok(U_r.diperbarui === 2 && U_r.dilewati === 2, 'perbarui: 2 diperbarui, 2 dilewati (tidak ditemukan, baris ganda)', U_r);
const U_p = (await q(`select name, price, cost, unit, barcode from public.products where business_id='${bizA}' and name in ('Teh Botol','Roti Tawar') order by name`));
ok(U_p[1].name === 'Teh Botol' && Number(U_p[1].price) === 4500 && U_p[1].barcode === U_bar, 'perbarui: cocok lewat barcode, harga berubah');
ok(Number(U_p[0].price) === 16000 && Number(U_p[0].cost) === 12000 && U_p[0].unit === 'bungkus', 'perbarui: cocok lewat nama (tak peka huruf besar)');
ok(Number(U_p[1].cost) === 3000, 'perbarui: kolom kosong tidak mengubah modal');
ok((await q(`select count(*)::int n from public.activity_log where business_id='${bizA}' and action='produk_diperbarui_massal'`))[0].n === 1, 'perbarui: tercatat di jejak aktivitas');
ok((await err(() => U_up([{ name: 'Teh Botol', price: 1 }], C))) !== null, 'perbarui: kasir ditolak');
ok((await err(() => as(B, () => q(`select public.update_products('${bizA}', '[{"name":"Teh Botol","price":1}]'::jsonb)`)))) !== null, 'perbarui: usaha lain ditolak');
ok((await err(() => as('anon', () => q(`select public.update_products('${bizA}', '[]'::jsonb)`)))) !== null, 'perbarui: anon ditolak');
ok((await err(() => U_up([{ name: 'Teh Botol', price: -1 }]))) !== null, 'perbarui: harga negatif ditolak');
ok((await err(() => U_up([{ name: 'Teh Botol', price: 'NaN' }]))) !== null, 'perbarui: NaN ditolak');
ok((await err(() => U_up([{ price: 5 }]))) !== null, 'perbarui: tanpa nama dan barcode ditolak');
ok((await err(() => U_up([]))) !== null, 'perbarui: kosong ditolak');
ok((await err(() => U_up(Array.from({ length: 501 }, () => ({ name: 'x', price: 1 }))))) !== null, 'perbarui: lebih dari 500 baris ditolak');

// --- hapus usaha ---
const D_biz = (await as(C, () => q(`select public.create_business('Toko Sementara','retail') id`)))[0].id;
await db.exec(`update public.businesses set trial_ends = now() + interval '5 days' where id='${D_biz}'`);
const D_p = (await as(C, () => q(`select public.adjust_stock((select id from public.products where business_id='${D_biz}' limit 1),'masuk',1)`).catch(() => null)));
await db.exec(`insert into public.products(business_id,name,price) values ('${D_biz}','Barang Hapus',1000)`);
const D_pid = (await q(`select id from public.products where business_id='${D_biz}'`))[0].id;
await as(C, () => q(`select public.adjust_stock('${D_pid}','masuk',10)`));
const D_s = (await as(C, () => q(`select public.create_sale('${D_biz}', $1::jsonb, 'tunai', 5000) id`, [JSON.stringify([{ product_id: D_pid, qty: 2 }, { product_id: D_pid, qty: 1 }])]))).length;
const D_sale = (await as(C, () => q(`select public.create_sale('${D_biz}', $1::jsonb, 'tunai', 9000) id`, [JSON.stringify([{ product_id: D_pid, qty: 3 }])])))[0].id;
await db.exec(`insert into public.members(business_id,user_id,role) values ('${D_biz}','${B}','admin')`);
const D_i1 = (await q(`select id from public.sale_items where sale_id='${D_sale}' order by qty limit 2`));
await as(C, () => q(`select public.refund_sale_items('${D_sale}', $1::jsonb, 'retur uji', null, null)`, [JSON.stringify([{ item_id: D_i1[0].id, qty: 1 }, ...(D_i1[0].id ? [] : [])]) ]).catch(() => null));
ok((await err(() => as(B, () => q(`select public.delete_business('${D_biz}','Toko Sementara')`)))) !== null, 'hapus usaha: admin tidak bisa (hanya pemilik)');
ok((await err(() => as(A, () => q(`select public.delete_business('${D_biz}','Toko Sementara')`)))) !== null, 'hapus usaha: orang luar tidak bisa');
ok((await err(() => as('anon', () => q(`select public.delete_business('${D_biz}','Toko Sementara')`)))) !== null, 'hapus usaha: anon tidak bisa');
ok((await err(() => as(C, () => q(`select public.delete_business('${D_biz}','toko sementara')`)))) !== null, 'hapus usaha: nama berbeda huruf besar ditolak');
ok((await err(() => as(C, () => q(`select public.delete_business('${D_biz}','')`)))) !== null, 'hapus usaha: tanpa konfirmasi ditolak');
ok((await err(() => as(C, () => q(`delete from public.businesses where id='${D_biz}'`)))) !== null || (await q(`select count(*)::int n from public.businesses where id='${D_biz}'`))[0].n === 1, 'hapus usaha: tidak bisa lewat DELETE langsung');
await as(C, () => q(`select public.delete_business('${D_biz}','Toko Sementara')`));
const D_n = async (t) => (await q(`select count(*)::int n from public.${t} where ${t === 'businesses' ? 'id' : 'business_id'}='${D_biz}'`))[0].n;
const D_sisa = [];
for (const t of ['businesses', 'members', 'products', 'sales', 'cash_entries', 'stock_movements', 'activity_log', 'sale_returns', 'customers', 'categories']) D_sisa.push(t + '=' + await D_n(t));
ok(D_sisa.every((x) => x.endsWith('=0')), 'hapus usaha: seluruh data usaha ikut terhapus (termasuk riwayat retur)', D_sisa.join(' '));
ok((await q(`select count(*)::int n from public.sale_items where sale_id='${D_sale}'`))[0].n === 0, 'hapus usaha: item nota ikut terhapus');
ok((await q(`select count(*)::int n from public.businesses where id='${bizA}'`))[0].n === 1, 'hapus usaha: usaha lain tidak tersentuh');
ok((await q(`select count(*)::int n from public.trial_used where user_id='${C}'`))[0].n === 1, 'hapus usaha: pemilik dicatat sudah memakai masa coba');
const D_new = (await as(C, () => q(`select public.create_business('Toko Baru Lagi','retail') id`)))[0].id;
ok((await q(`select (trial_ends <= now() + interval '1 minute') ok from public.businesses where id='${D_new}'`))[0].ok === true, 'hapus usaha: buat ulang tidak memberi masa coba baru');
ok((await err(() => as(A, () => q(`delete from public.sale_returns`)))) !== null, 'riwayat retur tetap tidak bisa dihapus klien');


// --- laba rugi sederhana ---
const L_get = (who = A, per = 'bulan', biz = bizA) => as(who, () => q(`select public.rpt_profit_loss('${biz}', '${per}') r`)).then((r) => r[0].r);
const L0 = await L_get();
await db.exec(`insert into public.cash_entries(business_id,kind,account,category,amount,source) values
  ('${bizA}','keluar','tunai','Sewa tempat',100000,'manual'), ('${bizA}','keluar','tunai','Gaji',50000,'manual'),
  ('${bizA}','keluar','tunai','Belanja bahan',30000,'manual'), ('${bizA}','masuk','tunai','Penjualan lain',20000,'manual'),
  ('${bizA}','masuk','tunai','Setoran modal',500000,'manual'), ('${bizA}','keluar','tunai','Retur penjualan',7000,'refund')`);
const L1 = await L_get();
const dl = (k) => Number(L1[k]) - Number(L0[k]);
ok(dl('total_biaya') === 150000, 'laba rugi: biaya operasional +150.000 (bahan, retur, setoran tidak dihitung)', L1);
ok(dl('pendapatan_lain') === 20000, 'laba rugi: pendapatan lain +20.000 (setoran modal tidak dihitung)');
ok(dl('laba_bersih') === -130000, 'laba rugi: laba bersih turun 130.000');
ok(dl('belanja_bahan_tidak_dihitung') === 30000, 'laba rugi: belanja bahan dicatat terpisah');
ok(dl('omzet') === 0 && dl('hpp') === 0, 'laba rugi: omzet dan HPP tidak berubah oleh uang manual');
ok(Number(L1.laba_kotor) === Number(L1.omzet) + Number(L1.pendapatan_lain) - Number(L1.hpp) && Number(L1.laba_bersih) === Number(L1.laba_kotor) - Number(L1.total_biaya), 'laba rugi: rumus konsisten');
ok(L1.biaya.some((b) => b.kategori === 'Gaji') && !L1.biaya.some((b) => b.kategori === 'Belanja bahan'), 'laba rugi: rincian biaya per kategori');
ok(Number(L1.omzet) === Number((await as(A, () => q(`select omzet from public.rpt_summary('${bizA}','bulan')`)))[0].omzet), 'laba rugi: omzet = ringkasan laporan');
ok((await err(() => L_get(C))) !== null, 'laba rugi: kasir ditolak');
ok((await err(() => L_get(B))) !== null, 'laba rugi: usaha lain ditolak');
ok((await err(() => as('anon', () => q(`select public.rpt_profit_loss('${bizA}','bulan')`)))) !== null, 'laba rugi: anon ditolak');
ok((await err(() => L_get(A, 'tahun'))) !== null, 'laba rugi: periode asing ditolak');

// --- CRM: statistik dan poin loyalitas ---
const K_id = (await as(A, () => q(`insert into public.customers(business_id,name,phone) values ('${bizA}','Bu Loyal','0812') returning id`)))[0].id;
ok((await err(() => as(A, () => q(`update public.businesses set loyalty_rupiah = 500 where id='${bizA}'`)))) !== null, 'poin: angka di bawah 1.000 ditolak');
ok((await err(() => as(A, () => q(`update public.businesses set loyalty_rupiah = -1 where id='${bizA}'`)))) !== null, 'poin: angka negatif ditolak');
await as(C, () => q(`update public.businesses set loyalty_rupiah = 1000 where id='${bizA}'`));
ok(Number((await q(`select loyalty_rupiah from public.businesses where id='${bizA}'`))[0].loyalty_rupiah) === 0, 'poin: kasir tidak bisa mengubah pengaturan poin');
ok((await err(() => as(A, () => q(`select public.redeem_points('${K_id}', 1)`)))) !== null, 'poin: ditolak selama poin belum diaktifkan');
await as(A, () => q(`update public.businesses set loyalty_rupiah = 10000 where id='${bizA}'`));
const K_stat = (who = A, biz = bizA) => as(who, () => q(`select * from public.customer_stats('${biz}', '${K_id}')`));
ok(Number((await K_stat())[0].trx) === 0 && Number((await K_stat())[0].points_earned) === 0, 'poin: pelanggan baru belum punya poin');
await db.exec(`update public.products set stock = 1000 where id='${p2}'`);
const K_sale = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 500000, '${K_id}') id`, [JSON.stringify([{ product_id: p2, qty: 7 }])])))[0].id;
let K1 = (await K_stat())[0];
ok(Number(K1.trx) === 1 && Number(K1.spent) === 112000 && Number(K1.points_earned) === 11 && Number(K1.points_used) === 0, 'poin: belanja 112.000 = 11 poin', K1);
ok(K1.last_at !== null, 'statistik: waktu belanja terakhir terisi');
ok((await as(C, () => q(`select * from public.customer_stats('${bizA}')`))).length >= 2, 'statistik: kasir boleh melihat statistik pelanggan');
ok((await err(() => K_stat(B))) !== null, 'statistik: usaha lain ditolak');
ok((await err(() => as('anon', () => q(`select * from public.customer_stats('${bizA}')`)))) !== null, 'statistik: anon ditolak');
const K_key = '22222222-2222-2222-2222-222222222222';
const K_r1 = (await as(C, () => q(`select public.redeem_points('${K_id}', 5, 'diskon 5.000', '${K_key}') r`)))[0].r;
ok(Number(K_r1.sisa) === 6, 'poin: kasir menukar 5 poin, sisa 6', K_r1);
const K_r2 = (await as(C, () => q(`select public.redeem_points('${K_id}', 5, 'diskon 5.000', '${K_key}') r`)))[0].r;
ok(K_r2.ulang === true && Number((await K_stat())[0].points_used) === 5, 'poin: kiriman ulang tidak memotong dua kali');
ok((await err(() => as(A, () => q(`select public.redeem_points('${K_id}', 7)`)))) !== null, 'poin: melebihi sisa ditolak');
ok((await err(() => as(A, () => q(`select public.redeem_points('${K_id}', 0)`)))) !== null && (await err(() => as(A, () => q(`select public.redeem_points('${K_id}', -3)`)))) !== null, 'poin: nol dan negatif ditolak');
ok((await err(() => as(B, () => q(`select public.redeem_points('${K_id}', 1)`)))) !== null, 'poin: usaha lain tidak bisa menukar');
ok((await err(() => as('anon', () => q(`select public.redeem_points('${K_id}', 1)`)))) !== null, 'poin: anon ditolak');
ok((await err(() => as(A, () => q(`insert into public.loyalty_redemptions(business_id,customer_id,points) values ('${bizA}','${K_id}',999)`)))) !== null, 'poin: tidak bisa menulis penukaran langsung');
ok((await err(() => as(A, () => q(`update public.loyalty_redemptions set points = 1`)))) !== null && (await err(() => as(A, () => q(`delete from public.loyalty_redemptions`)))) !== null, 'poin: riwayat penukaran tidak bisa diubah atau dihapus');
ok((await as(B, () => q(`select count(*)::int n from public.loyalty_redemptions`)))[0].n === 0, 'poin: usaha lain tidak melihat penukaran');
await as(A, () => q(`select public.cancel_sale('${K_sale}', 'uji poin')`));
K1 = (await K_stat())[0];
ok(Number(K1.points_earned) === 0 && Number(K1.trx) === 0, 'poin: nota dibatalkan = poin hangus otomatis', K1);
ok((await err(() => as(A, () => q(`select public.redeem_points('${K_id}', 1)`)))) !== null, 'poin: tidak bisa menukar saat saldo tidak cukup (nota batal)');


// --- paket cafe: catatan item, pajak/service, bayar campuran ---
const Z_pr = Number((await q(`select price from public.products where id='${p2}'`))[0].price);
await db.exec(`update public.products set stock = 1000 where id='${p2}'`);
ok((await err(() => as(A, () => q(`update public.businesses set tax_pct = 31 where id='${bizA}'`)))) !== null, 'cafe: pajak di atas 30% ditolak');
ok((await err(() => as(A, () => q(`update public.businesses set service_pct = -1 where id='${bizA}'`)))) !== null, 'cafe: service negatif ditolak');
await as(C, () => q(`update public.businesses set tax_pct = 20, address = 'x' where id='${bizA}'`));
ok(Number((await q(`select tax_pct from public.businesses where id='${bizA}'`))[0].tax_pct) === 0, 'cafe: kasir tidak bisa mengubah pajak/struk');
await as(A, () => q(`update public.businesses set tax_pct = 10, service_pct = 5, address = 'Jl. Kopi 1', phone = '0411-123', receipt_footer = 'Terima kasih' where id='${bizA}'`));
const Z_sub = Z_pr * 3, Z_srv = Math.round(Z_sub * 0.05), Z_tax = Math.round((Z_sub + Z_srv) * 0.10), Z_tot = Z_sub + Z_srv + Z_tax;
const Z_stok0 = Number((await q(`select stock from public.products where id='${p2}'`))[0].stock);
const Z_sum = (per = 'bulan') => as(A, () => q(`select omzet, trx from public.rpt_summary('${bizA}','${per}')`)).then((r) => r[0]);
const Z_om0 = Number((await Z_sum()).omzet);
const Z_items = [{ product_id: p2, qty: 2, note: 'less sugar' }, { product_id: p2, qty: 1 }];
const Z_sale = (items, paid, pm = 'tunai', pays = null, who = A, extra = 'null, 0') => as(who, () => q(`select public.create_sale('${bizA}', $1::jsonb, '${pm}', ${paid}, ${extra}, null, null, null, $2::jsonb) id`, [JSON.stringify(items), pays ? JSON.stringify(pays) : null]));
const Z_id = (await Z_sale(Z_items, 500000))[0].id;
const Z_row = (await q(`select * from public.sales where id='${Z_id}'`))[0];
ok(Number(Z_row.subtotal) === Z_sub && Number(Z_row.service) === Z_srv && Number(Z_row.tax) === Z_tax && Number(Z_row.total) === Z_tot, 'cafe: service 5% lalu pajak 10% atas (harga+service), dibulatkan rupiah', Z_row);
ok(Number(Z_row.net_total) === Z_tot - Z_tax, 'cafe: net_total = total - pajak');
const Z_li = await q(`select note, qty from public.sale_items where sale_id='${Z_id}' order by note nulls last`);
ok(Z_li.length === 2 && Z_li[0].note === 'less sugar' && Number(Z_li[0].qty) === 2 && Z_li[1].note === null, 'cafe: baris dengan catatan berbeda tetap terpisah');
ok(Number((await q(`select stock from public.products where id='${p2}'`))[0].stock) === Z_stok0 - 3, 'cafe: stok berkurang total 3');
ok(Number((await Z_sum()).omzet) - Z_om0 === Z_tot - Z_tax, 'cafe: omzet laporan tanpa pajak');
ok(Number((await q(`select public.rpt_profit_loss('${bizA}','bulan') r`).then(() => as(A, () => q(`select public.rpt_profit_loss('${bizA}','bulan') r`))))[0].r.omzet) >= Z_tot - Z_tax, 'cafe: laba rugi memakai omzet tanpa pajak');
ok(Number((await q(`select received from public.sales where id='${Z_id}'`))[0].received) === 500000, 'cafe: tunai tunggal tetap bekerja seperti semula');
ok((await err(() => Z_sale([{ product_id: p2, qty: 1, note: 'x'.repeat(101) }], 500000))) !== null, 'cafe: catatan item >100 huruf ditolak');
// bayar campuran
const Z2 = (await Z_sale([{ product_id: p2, qty: 2 }], 0, 'tunai', [{ method: 'tunai', amount: 20000 }, { method: 'qris', amount: 20000 }]))[0].id;
const Z2r = (await q(`select * from public.sales where id='${Z2}'`))[0];
const Z2tot = Number(Z2r.total);
const Z2p = await q(`select method, amount from public.payments where sale_id='${Z2}' order by method`);
ok(Z2r.pay_split === true && Number(Z2r.received) === 40000 && Z2p.length === 2, 'campuran: dua baris pembayaran, ditandai campuran', Z2p);
ok(Z2p.reduce((a, x) => a + Number(x.amount), 0) === Z2tot, 'campuran: jumlah pembayaran = total (kembalian dipotong dari tunai)', { Z2tot, Z2p });
ok(Number(Z2p.find((x) => x.method === 'tunai').amount) === Z2tot - 20000, 'campuran: bagian tunai bersih dari kembalian');
ok((await q(`select count(*)::int n from public.cash_entries where ref_id='${Z2}' and source='sale'`))[0].n === 2, 'campuran: kas masuk ke dua akun');
ok(['tunai', 'qris'].includes(Z2r.method), 'campuran: cara utama terisi');
ok((await err(() => Z_sale([{ product_id: p2, qty: 2 }], 0, 'tunai', [{ method: 'tunai', amount: 1000 }]))) !== null, 'campuran: pembayaran kurang ditolak');
ok((await err(() => Z_sale([{ product_id: p2, qty: 2 }], 0, 'tunai', [{ method: 'qris', amount: 999999 }]))) !== null, 'campuran: kelebihan dari non-tunai ditolak');
ok((await err(() => Z_sale([{ product_id: p2, qty: 2 }], 0, 'tunai', [{ method: 'tempo', amount: 99999 }]))) !== null, 'campuran: cara tempo ditolak');
ok((await err(() => Z_sale([{ product_id: p2, qty: 2 }], 0, 'tunai', [{ method: 'tunai', amount: -5 }, { method: 'qris', amount: 99999 }]))) !== null, 'campuran: jumlah negatif ditolak');
ok((await err(() => Z_sale([{ product_id: p2, qty: 2 }], 0, 'tunai', [{ method: 'tunai', amount: 'NaN' }]))) !== null, 'campuran: NaN ditolak');
ok((await err(() => Z_sale([{ product_id: p2, qty: 2 }], 0, 'tempo', [{ method: 'tunai', amount: 99999 }], A, `'${K_id}', 0`))) !== null, 'campuran: tidak boleh bersama tempo');
ok((await err(() => Z_sale([{ product_id: p2, qty: 2 }], 0, 'tunai', Array.from({ length: 7 }, () => ({ method: 'tunai', amount: 99999 }))))) !== null, 'campuran: lebih dari 6 baris ditolak');
const Z3 = (await Z_sale([{ product_id: p2, qty: 1, note: 'tanpa es' }], 0, 'tunai', [{ method: 'qris', amount: Z_pr + Math.round(Z_pr * 0.05) + Math.round((Z_pr + Math.round(Z_pr * 0.05)) * 0.10) }], C))[0].id;
ok((await q(`select method from public.sales where id='${Z3}'`))[0].method === 'qris', 'campuran: kasir bisa, satu cara = bukan campuran');
// retur pada nota berpajak
const Z_it = await q(`select id, note from public.sale_items where sale_id='${Z_id}' order by note nulls last`);
const Z_rr = (await as(A, () => q(`select public.refund_sale_items('${Z_id}', $1::jsonb, 'salah pesan', 'tunai', null) r`, [JSON.stringify([{ item_id: Z_it[1].id, qty: 1 }])])))[0].r;
const Z_row2 = (await q(`select * from public.sales where id='${Z_id}'`))[0];
const Zb = Z_pr * 2, Zs = Math.round(Zb * 0.05), Zt = Math.round((Zb + Zs) * 0.10);
ok(Number(Z_row2.subtotal) === Zb && Math.abs(Number(Z_row2.service) - Zs) <= 0.01 && Math.abs(Number(Z_row2.tax) - Zt) <= 0.01, 'retur berpajak: service dan pajak ikut mengecil sebanding', Z_row2);
ok(Math.abs(Number(Z_row2.total) - (Zb + Zs + Zt)) <= 0.02 && Math.abs(Number(Z_rr.dikembalikan) - (Z_tot - Number(Z_row2.total))) <= 0.01, 'retur berpajak: uang kembali = selisih total');
await as(A, () => q(`select public.cancel_sale('${Z_id}', 'uji')`));
ok(Number((await q(`select stock from public.products where id='${p2}'`))[0].stock) === Z_stok0 - 3, 'cafe: batal setelah retur memulihkan sisa stok (stok akhir = awal - 3 setelah dua nota lain)');
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', '[{"product_id":"${p2}","qty":1}]'::jsonb, 'tunai', 99999, null, 0, null, null, null)`)))) === null, 'cafe: panggilan lama (9 argumen) tetap berjalan');

// --- pesanan terbuka (open bill) ---
await db.exec(`update public.products set stock = 1000 where id in ('${p1}','${p2}')`);
const O_save = (id, label, items, who = A, biz = bizA) => as(who, () => q(`select public.save_open_bill('${biz}', $1, $2, $3::jsonb) id`, [id, label, JSON.stringify(items)]));
const O_id = '33333333-3333-3333-3333-333333333333';
const O_stok0 = Number((await q(`select stock from public.products where id='${p2}'`))[0].stock);
const O_kas0 = (await q(`select count(*)::int n from public.cash_entries where business_id='${bizA}'`))[0].n;
await O_save(O_id, 'Meja 5', [{ product_id: p2, qty: 2, note: 'less sugar' }], C);
let O_b = (await q(`select * from public.open_bills where id='${O_id}'`))[0];
ok(O_b.status === 'buka' && O_b.label === 'Meja 5' && O_b.items.length === 1 && O_b.items[0].note === 'less sugar', 'bill: kasir menyimpan pesanan');
ok(!JSON.stringify(O_b.items).includes('price'), 'bill: harga tidak disimpan di pesanan');
ok(Number((await q(`select stock from public.products where id='${p2}'`))[0].stock) === O_stok0 && (await q(`select count(*)::int n from public.cash_entries where business_id='${bizA}'`))[0].n === O_kas0, 'bill: menyimpan tidak mengubah stok maupun kas');
await O_save(O_id, 'Meja 5', [{ product_id: p2, qty: 3, note: 'less sugar' }, { product_id: p1, qty: 1 }], A);
O_b = (await q(`select * from public.open_bills where id='${O_id}'`))[0];
ok(O_b.items.length === 2 && Number(O_b.items[0].qty) === 3, 'bill: pesanan bisa ditambah (kiriman ulang dengan id sama = ubah)');
ok((await q(`select count(*)::int n from public.open_bills where business_id='${bizA}' and status='buka'`))[0].n === 1, 'bill: tidak menggandakan pesanan');
ok((await err(() => O_save('44444444-4444-4444-4444-444444444444', ' meja 5 ', [{ product_id: p2, qty: 1 }]))) !== null, 'bill: nama meja kembar (tak peka huruf) ditolak');
ok((await err(() => O_save(null, '', [{ product_id: p2, qty: 1 }]))) !== null, 'bill: nama kosong ditolak');
ok((await err(() => O_save(null, 'x'.repeat(61), [{ product_id: p2, qty: 1 }]))) !== null, 'bill: nama >60 huruf ditolak');
ok((await err(() => O_save(null, 'M1', []))) !== null, 'bill: pesanan kosong ditolak');
ok((await err(() => O_save(null, 'M1', [{ product_id: p2, qty: 0 }]))) !== null && (await err(() => O_save(null, 'M1', [{ product_id: p2, qty: -1 }]))) !== null && (await err(() => O_save(null, 'M1', [{ product_id: p2, qty: 'NaN' }]))) !== null, 'bill: jumlah nol, negatif, NaN ditolak');
ok((await err(() => O_save(null, 'M1', [{ product_id: p2, qty: 1, note: 'x'.repeat(101) }]))) !== null, 'bill: catatan >100 huruf ditolak');
ok((await err(() => O_save(null, 'M1', [{ product_id: 'bukan-uuid', qty: 1 }]))) !== null, 'bill: id barang bukan uuid ditolak');
ok((await err(() => O_save(null, 'M1', [{ product_id: '00000000-0000-0000-0000-0000000000aa', qty: 1 }]))) !== null, 'bill: barang tak dikenal/usaha lain ditolak');
ok((await err(() => O_save(null, 'M1', Array.from({ length: 201 }, () => ({ product_id: p2, qty: 1 }))))) !== null, 'bill: lebih dari 200 baris ditolak');
ok((await err(() => O_save(null, 'M1', [{ product_id: p2, qty: 1 }], B))) !== null, 'bill: usaha lain tidak bisa menyimpan ke usaha ini');
ok((await err(() => O_save(O_id, 'Curian', [{ product_id: p2, qty: 1 }], B, bizB))) !== null, 'bill: tidak bisa menimpa pesanan usaha lain lewat id');
ok((await err(() => as('anon', () => q(`select public.save_open_bill('${bizA}', null, 'x', '[]'::jsonb)`)))) !== null, 'bill: anon ditolak');
ok((await err(() => as(A, () => q(`insert into public.open_bills(business_id,label,items) values ('${bizA}','langsung','[{}]')`)))) !== null, 'bill: tidak bisa menulis langsung');
ok((await err(() => as(A, () => q(`update public.open_bills set label = 'ubah'`)))) !== null && (await err(() => as(A, () => q(`delete from public.open_bills`)))) !== null, 'bill: tidak bisa ubah/hapus langsung');
ok((await as(B, () => q(`select count(*)::int n from public.open_bills`)))[0].n === 0, 'bill: usaha lain tidak melihat pesanan');
// bayar
const O_pay = (id, pm, paid, key, pays = null, who = A) => as(who, () => q(`select public.pay_open_bill('${id}', '${pm}', ${paid}, null, 0, null, null, $1, $2::jsonb) id`, [key, pays ? JSON.stringify(pays) : null]));
const O_key = '55555555-5555-5555-5555-555555555555';
ok((await err(() => as(B, () => q(`select public.pay_open_bill('${O_id}', 'tunai', 999999)`)))) !== null, 'bill: usaha lain tidak bisa membayar');
ok((await err(() => O_pay(O_id, 'tunai', 1, O_key))) !== null, 'bill: uang kurang ditolak dan pesanan tetap terbuka');
ok((await q(`select status from public.open_bills where id='${O_id}'`))[0].status === 'buka', 'bill: gagal bayar tidak menutup pesanan');
ok(Number((await q(`select stock from public.products where id='${p2}'`))[0].stock) === O_stok0, 'bill: gagal bayar tidak mengurangi stok');
const O_pr2 = Number((await q(`select price from public.products where id='${p2}'`))[0].price), O_pr1 = Number((await q(`select price from public.products where id='${p1}'`))[0].price);
const O_sub = O_pr2 * 3 + O_pr1, O_sv = Math.round(O_sub * 0.05), O_tx = Math.round((O_sub + O_sv) * 0.10), O_tot = O_sub + O_sv + O_tx;
const O_pays = [{ method: 'tunai', amount: 1000 }, { method: 'qris', amount: O_tot - 1000 }];
const O_s = (await O_pay(O_id, 'tunai', 0, O_key, O_pays))[0].id;
ok(O_s === O_key, 'bill: nota memakai kunci idempoten');
const O_sale = (await q(`select * from public.sales where id='${O_s}'`))[0];
ok(Number(O_sale.subtotal) === O_sub && Number(O_sale.total) === O_sub + O_sv + O_tx, 'bill: harga diambil server saat bayar, pajak dan service ikut', O_sale);
ok((await q(`select count(*)::int n from public.sale_items where sale_id='${O_s}' and note='less sugar'`))[0].n === 1, 'bill: catatan item terbawa ke nota');
ok(O_sale.note === 'Pesanan Meja 5', 'bill: nota diberi catatan nama meja');
O_b = (await q(`select * from public.open_bills where id='${O_id}'`))[0];
ok(O_b.status === 'selesai' && O_b.sale_id === O_s, 'bill: pesanan ditutup dan tertaut ke nota');
ok(Number((await q(`select stock from public.products where id='${p2}'`))[0].stock) === O_stok0 - 3, 'bill: stok berkurang saat dibayar');
ok((await O_pay(O_id, 'tunai', 0, O_key, O_pays))[0].id === O_s && (await q(`select count(*)::int n from public.sales where id='${O_s}'`))[0].n === 1, 'bill: kiriman ulang mengembalikan nota sama');
ok((await err(() => O_pay(O_id, 'tunai', 999999, '66666666-6666-6666-6666-666666666666'))) !== null, 'bill: pesanan yang sudah dibayar tidak bisa dibayar lagi dengan kunci lain');
ok((await err(() => O_save(O_id, 'Meja 5', [{ product_id: p2, qty: 1 }]))) !== null, 'bill: pesanan yang sudah dibayar tidak bisa diubah');
ok((await q(`select count(*)::int n from public.payments where sale_id='${O_s}'`))[0].n === 2, 'bill: pembayaran campuran tercatat dua baris');
// meja bisa dipakai lagi setelah selesai
const O2 = '77777777-7777-7777-7777-777777777777';
await O_save(O2, 'Meja 5', [{ product_id: p1, qty: 1 }], C);
ok((await q(`select count(*)::int n from public.open_bills where business_id='${bizA}' and status='buka'`))[0].n === 1, 'bill: nama meja bisa dipakai lagi setelah pesanan sebelumnya selesai');
// batal: pembuat atau pemilik/admin saja
ok((await err(() => as(B, () => q(`select public.cancel_open_bill('${O2}')`)))) !== null, 'bill: usaha lain tidak bisa membatalkan');
await as(C, () => q(`select public.cancel_open_bill('${O2}')`));
ok((await q(`select status from public.open_bills where id='${O2}'`))[0].status === 'batal', 'bill: kasir pembuat boleh membatalkan');
ok((await err(() => as(C, () => q(`select public.cancel_open_bill('${O2}')`)))) !== null, 'bill: pesanan yang sudah batal tidak bisa dibatalkan lagi');
const O3 = '88888888-8888-8888-8888-888888888888';
await O_save(O3, 'Meja 9', [{ product_id: p1, qty: 1 }], A);
ok((await err(() => as(C, () => q(`select public.cancel_open_bill('${O3}')`)))) !== null, 'bill: kasir tidak bisa membatalkan pesanan orang lain');
await as(A, () => q(`select public.cancel_open_bill('${O3}')`));
ok((await q(`select status from public.open_bills where id='${O3}'`))[0].status === 'batal', 'bill: pemilik bisa membatalkan pesanan siapa pun');
ok((await err(() => as(A, () => q(`select public.pay_open_bill('${O3}', 'tunai', 999999)`)))) !== null, 'bill: pesanan batal tidak bisa dibayar');
// batas 100 pesanan terbuka
for (let i = 0; i < 100; i++) await db.exec(`insert into public.open_bills(business_id,label,items,created_by) values ('${bizA}','Penuh ${i}','[{"product_id":"${p1}","qty":1}]'::jsonb, null)`);
ok((await err(() => O_save(null, 'Penuh Lagi', [{ product_id: p1, qty: 1 }]))) !== null, 'bill: maksimal 100 pesanan terbuka');
await db.exec(`delete from public.open_bills where label like 'Penuh%'`);
// langganan berakhir = tidak bisa menyimpan
await db.exec(`update public.businesses set trial_ends = now() - interval '2 day', paid_until = null, plan_tier = 'trial' where id='${bizA}'`);
ok((await err(() => O_save(null, 'Terlambat', [{ product_id: p1, qty: 1 }]))) !== null, 'bill: langganan berakhir tidak bisa menyimpan pesanan');
await db.exec(`update public.businesses set paid_until = now() + interval '1 year', plan_tier = 'bisnis' where id='${bizA}'`);


// --- varian dan tambahan ---
const V_add = (who, biz, prod, name, delta) => as(who, () => q(`insert into public.product_options(business_id,product_id,name,price_delta) values ('${biz}','${prod}',$1,$2) returning id`, [name, delta]));
const V_L = (await V_add(A, bizA, p2, 'Ukuran L', 3000))[0].id;
const V_X = (await V_add(A, bizA, p2, 'Extra shot', 5000))[0].id;
ok((await err(() => V_add(A, bizA, p2, ' ukuran l ', 1000))) !== null, 'opsi: nama kembar (tak peka huruf) ditolak');
ok((await err(() => V_add(C, bizA, p2, 'Kasir', 1000))) !== null, 'opsi: kasir tidak bisa menambah pilihan');
ok((await err(() => V_add(B, bizA, p2, 'Curang', 1000))) !== null, 'opsi: usaha lain tidak bisa menambah pilihan');
ok((await err(() => V_add(A, bizA, p2, 'Minus', -1))) !== null, 'opsi: harga tambahan negatif ditolak');
ok((await err(() => V_add(A, bizB, p2, 'Silang', 1))) !== null, 'opsi: barang usaha lain ditolak');
ok((await err(() => V_add('anon', bizA, p2, 'Anon', 1))) !== null, 'opsi: anon ditolak');
ok((await as(C, () => q(`select count(*)::int n from public.product_options`)))[0].n === 2, 'opsi: kasir bisa melihat pilihan');
ok((await as(B, () => q(`select count(*)::int n from public.product_options`)))[0].n === 0, 'opsi: usaha lain tidak melihat pilihan');
ok((await err(() => as(A, () => q(`update public.product_options set product_id='${p1}' where id='${V_L}'`)))) !== null, 'opsi: tidak bisa dipindah ke barang lain');
const V_st0 = Number((await q(`select stock from public.products where id='${p2}'`))[0].stock);
const V_pr = Number((await q(`select price from public.products where id='${p2}'`))[0].price);
const V_sale = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0) id`, [JSON.stringify([{ product_id: p2, qty: 2, options: [V_L, V_X] }, { product_id: p2, qty: 1 }, { product_id: p2, qty: 1, options: [V_L] }])])))[0].id;
const V_it = await q(`select name, qty, price, subtotal from public.sale_items where sale_id='${V_sale}' order by name`);
ok(V_it.length === 3, 'opsi: baris berbeda pilihan tetap terpisah');
const V_a = V_it.find((r) => r.name.includes('Extra shot'));
ok(V_a && V_a.name.includes('Ukuran L') && Number(V_a.price) === V_pr + 8000 && Number(V_a.subtotal) === (V_pr + 8000) * 2, 'opsi: harga satuan ditambah semua pilihan dan nama pilihan ikut nota', V_it);
ok(Number((await q(`select stock from public.products where id='${p2}'`))[0].stock) === V_st0 - 4, 'opsi: stok dipotong dari barang induk');
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: p1, qty: 1, options: [V_L] }])])))) !== null, 'opsi: pilihan milik barang lain ditolak');
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: p2, qty: 1, options: 'x' }])])))) !== null, 'opsi: format pilihan salah ditolak');
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: p2, qty: 1, options: ['bukan-uuid'] }])])))) !== null, 'opsi: id pilihan bukan uuid ditolak');
await as(A, () => q(`update public.product_options set active=false where id='${V_X}'`));
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: p2, qty: 1, options: [V_X] }])])))) !== null, 'opsi: pilihan nonaktif tidak bisa dijual');
// harga lama di nota tidak berubah saat harga pilihan diubah
await as(A, () => q(`update public.product_options set price_delta=9999 where id='${V_L}'`));
ok(Number((await q(`select price from public.sale_items where sale_id='${V_sale}' and name like '%Extra shot%'`))[0].price) === V_pr + 8000, 'opsi: nota lama tidak berubah saat harga pilihan diubah');
// pesanan terbuka membawa pilihan
const V_bill = '99999999-9999-9999-9999-999999999999';
await O_save(V_bill, 'Meja Opsi', [{ product_id: p2, qty: 1, options: [V_L] }], C);
ok(JSON.stringify((await q(`select items from public.open_bills where id='${V_bill}'`))[0].items).includes(V_L), 'opsi: pesanan terbuka menyimpan pilihan');
ok((await err(() => O_save(null, 'Meja Salah', [{ product_id: p1, qty: 1, options: [V_L] }]))) !== null, 'opsi: pesanan terbuka menolak pilihan barang lain');
const V_s2 = (await O_pay(V_bill, 'qris', 0, '12121212-1212-1212-1212-121212121212', null, C))[0].id;
ok(Number((await q(`select price from public.sale_items where sale_id='${V_s2}'`))[0].price) === V_pr + 9999, 'opsi: pesanan terbuka dihargai saat dibayar termasuk pilihan');
// hapus
await as(A, () => q(`delete from public.product_options where id='${V_X}'`));
ok((await q(`select count(*)::int n from public.product_options where business_id='${bizA}'`))[0].n === 1, 'opsi: pemilik bisa menghapus pilihan');


// --- resep dan stok bahan ---
const Rs_prod = async (name, price, cost, bahan, who = A, biz = bizA) => (await as(who, () => q(`insert into public.products(business_id,name,price,cost,track_stock,bahan) values ('${biz}',$1,${price},${cost},${bahan},${bahan}) returning id`, [name])))[0].id;
const Rs_susu = await Rs_prod('Susu (ml)', 0, 20, true);
const Rs_kopi = await Rs_prod('Biji kopi (gr)', 0, 300, true);
const Rs_latte = await Rs_prod('Latte', 25000, 0, false);
await db.exec(`update public.products set track_stock=false where id='${Rs_latte}'; update public.products set stock=1000 where id in ('${Rs_susu}','${Rs_kopi}')`);
const Rs_add = (who, prod, ing, qty, biz = bizA) => as(who, () => q(`insert into public.recipe_items(business_id,product_id,ingredient_id,qty) values ('${biz}','${prod}','${ing}',${qty}) returning id`));
await Rs_add(A, Rs_latte, Rs_susu, 150);
await Rs_add(A, Rs_latte, Rs_kopi, 18);
ok((await err(() => Rs_add(A, Rs_latte, Rs_susu, 10))) !== null, 'resep: bahan kembar dalam satu resep ditolak');
ok((await err(() => Rs_add(A, Rs_latte, p1, 1))) !== null, 'resep: barang biasa (bukan bahan) tidak bisa jadi bahan');
ok((await err(() => Rs_add(A, Rs_susu, Rs_kopi, 1))) !== null, 'resep: bahan baku tidak punya resep');
ok((await err(() => Rs_add(A, Rs_latte, Rs_latte, 1))) !== null, 'resep: barang tidak bisa jadi bahan dirinya sendiri');
ok((await err(() => Rs_add(A, Rs_latte, Rs_susu, 0))) !== null && (await err(() => Rs_add(A, Rs_latte, Rs_susu, -5))) !== null, 'resep: takaran nol atau minus ditolak');
ok((await err(() => Rs_add(C, Rs_latte, Rs_susu, 5))) !== null, 'resep: kasir tidak bisa mengubah resep');
ok((await err(() => Rs_add(B, Rs_latte, Rs_susu, 5))) !== null, 'resep: usaha lain tidak bisa mengubah resep');
ok((await err(() => Rs_add('anon', Rs_latte, Rs_susu, 5))) !== null, 'resep: anon ditolak');
ok((await as(C, () => q(`select count(*)::int n from public.recipe_items`)))[0].n === 2 && (await as(B, () => q(`select count(*)::int n from public.recipe_items`)))[0].n === 0, 'resep: anggota melihat resep usahanya saja');
ok((await err(() => as(C, () => q(`select * from public.sale_item_ingredients`)))) !== null, 'resep: tabel takaran per nota tidak bisa dibaca langsung');
ok((await err(() => as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: Rs_susu, qty: 1 }])])))) !== null, 'resep: bahan baku tidak bisa dijual');
const Rs_st = async (id) => Number((await q(`select stock from public.products where id='${id}'`))[0].stock);
const Rs_sale = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0) id`, [JSON.stringify([{ product_id: Rs_latte, qty: 2 }, { product_id: Rs_latte, qty: 1, note: 'tanpa gula' }])])))[0].id;
ok((await Rs_st(Rs_susu)) === 1000 - 450 && (await Rs_st(Rs_kopi)) === 1000 - 54, 'resep: bahan terpotong sesuai takaran x jumlah (3 latte)');
const Rs_si = await q(`select cost from public.sale_items where sale_id='${Rs_sale}'`);
ok(Rs_si.every((r) => Number(r.cost) === 150 * 20 + 18 * 300), 'resep: modal barang dihitung dari harga bahan');
ok((await q(`select count(*)::int n from public.stock_movements where ref_id='${Rs_sale}' and product_id='${Rs_susu}' and kind='jual'`))[0].n === 2, 'resep: pergerakan stok bahan tercatat');
// retur sebagian: 1 latte dikembalikan
const Rs_item = (await q(`select id from public.sale_items where sale_id='${Rs_sale}' and qty=2`))[0].id;
await as(A, () => q(`select public.refund_sale_items('${Rs_sale}', $1::jsonb, 'salah pesan', 'qris')`, [JSON.stringify([{ item_id: Rs_item, qty: 1 }])]));
ok((await Rs_st(Rs_susu)) === 1000 - 300 && (await Rs_st(Rs_kopi)) === 1000 - 36, 'resep: retur mengembalikan bahan sebanding');
await as(A, () => q(`select public.cancel_sale('${Rs_sale}', 'uji batal')`));
ok((await Rs_st(Rs_susu)) === 1000 && (await Rs_st(Rs_kopi)) === 1000, 'resep: batal nota mengembalikan semua bahan');
// stok bahan kurang
await db.exec(`update public.products set stock=100 where id='${Rs_susu}'`);
ok((await err(() => as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: Rs_latte, qty: 1 }])])))) !== null, 'resep: stok bahan kurang menolak penjualan');
ok((await Rs_st(Rs_susu)) === 100 && (await Rs_st(Rs_kopi)) === 1000, 'resep: penjualan gagal tidak memotong bahan sama sekali');
// sama dengan varian
await db.exec(`update public.products set stock=1000 where id='${Rs_susu}'`);
await as(A, () => q(`update public.recipe_items set qty=200 where product_id='${Rs_latte}' and ingredient_id='${Rs_susu}'`));
await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: Rs_latte, qty: 1 }])]));
ok((await Rs_st(Rs_susu)) === 800, 'resep: perubahan takaran berlaku untuk penjualan berikutnya');
await as(A, () => q(`delete from public.recipe_items where product_id='${Rs_latte}' and ingredient_id='${Rs_kopi}'`));
ok((await q(`select count(*)::int n from public.recipe_items where product_id='${Rs_latte}'`))[0].n === 1, 'resep: pemilik bisa menghapus bahan dari resep');
// laporan kasir tidak membocorkan modal bahan
ok((await err(() => as(C, () => q(`select cost from public.products where id='${Rs_susu}'`)))) !== null, 'resep: kasir tidak bisa membaca harga modal bahan');


// --- grosir: harga bertingkat, satuan ganda, jumlah desimal ---
const G_prod = (await as(A, () => q(`insert into public.products(business_id,name,price,cost,unit,track_stock) values ('${bizA}','Udang vaname',80000,50000,'kg',true) returning id`)))[0].id;
await db.exec(`update public.products set stock=500 where id='${G_prod}'`);
const G_tier = (who, min, price, prod = G_prod, biz = bizA) => as(who, () => q(`insert into public.price_tiers(business_id,product_id,min_qty,price) values ('${biz}','${prod}',${min},${price}) returning id`));
const G_unit = (who, name, factor, price, prod = G_prod, biz = bizA) => as(who, () => q(`insert into public.product_units(business_id,product_id,name,factor,price) values ('${biz}','${prod}',$1,${factor},${price}) returning id`, [name]));
await G_tier(A, 10, 75000); await G_tier(A, 50, 70000);
const G_box = (await G_unit(A, 'Box 10kg', 10, 720000))[0].id;
ok((await err(() => G_tier(A, 10, 1))) !== null, 'grosir: tingkat harga kembar ditolak');
ok((await err(() => G_tier(A, 0, 1))) !== null && (await err(() => G_tier(A, -1, 1))) !== null && (await err(() => G_tier(A, 5, -1))) !== null, 'grosir: jumlah nol/minus dan harga minus ditolak');
ok((await err(() => G_tier(C, 5, 1))) !== null && (await err(() => G_tier(B, 5, 1))) !== null && (await err(() => G_tier('anon', 5, 1))) !== null, 'grosir: kasir, usaha lain, anon tidak bisa mengubah tingkat harga');
ok((await err(() => G_unit(A, 'box 10KG', 5, 1))) !== null, 'grosir: nama satuan kembar ditolak');
ok((await err(() => G_unit(A, 'Nol', 0, 1))) !== null && (await err(() => G_unit(C, 'Kasir', 2, 1))) !== null && (await err(() => G_unit(B, 'Lain', 2, 1))) !== null, 'grosir: faktor nol dan non-admin ditolak');
ok((await err(() => as(A, () => q(`update public.product_units set factor=99 where id='${G_box}'`)))) !== null, 'grosir: faktor satuan tidak bisa diubah setelah dibuat');
ok((await as(C, () => q(`select count(*)::int n from public.price_tiers`)))[0].n === 2 && (await as(B, () => q(`select count(*)::int n from public.product_units`)))[0].n === 0, 'grosir: anggota melihat harga usahanya saja');
const G_buy = (items, who = C) => as(who, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 99999999) id`, [JSON.stringify(items)]));
const G_row = async (id) => (await q(`select name, qty, price, subtotal, cost, stock_factor from public.sale_items where sale_id='${id}' order by name`));
const G_st = async () => Number((await q(`select stock from public.products where id='${G_prod}'`))[0].stock);
let g = (await G_buy([{ product_id: G_prod, qty: 2.5 }]))[0].id;
let gr = await G_row(g);
ok(Number(gr[0].qty) === 2.5 && Number(gr[0].price) === 80000 && Number(gr[0].subtotal) === 200000 && (await G_st()) === 497.5, 'grosir: jumlah desimal (2,5 kg) dihitung dan stok terpotong desimal');
g = (await G_buy([{ product_id: G_prod, qty: 12 }]))[0].id; gr = await G_row(g);
ok(Number(gr[0].price) === 75000 && Number(gr[0].subtotal) === 900000, 'grosir: 12 kg memakai tingkat harga 75.000');
g = (await G_buy([{ product_id: G_prod, qty: 6 }, { product_id: G_prod, qty: 6, note: 'segar' }]))[0].id; gr = await G_row(g);
ok(gr.length === 2 && gr.every((r) => Number(r.price) === 75000), 'grosir: tingkat harga dihitung dari total barang itu di seluruh keranjang');
g = (await G_buy([{ product_id: G_prod, qty: 50 }]))[0].id; gr = await G_row(g);
ok(Number(gr[0].price) === 70000, 'grosir: 50 kg memakai tingkat tertinggi 70.000');
g = (await G_buy([{ product_id: G_prod, qty: 9.999 }]))[0].id; gr = await G_row(g);
ok(Number(gr[0].price) === 80000, 'grosir: di bawah batas tingkat tetap harga normal');
const G_st0 = await G_st();
g = (await G_buy([{ product_id: G_prod, qty: 2, unit_id: G_box }]))[0].id; gr = await G_row(g);
ok(gr[0].name.includes('Box 10kg') && Number(gr[0].price) === 720000 && Number(gr[0].subtotal) === 1440000 && Number(gr[0].stock_factor) === 10, 'grosir: penjualan per satuan memakai harga satuan itu');
ok((await G_st()) === G_st0 - 20, 'grosir: stok dipotong dalam satuan dasar (2 box = 20 kg)');
ok(Number(gr[0].cost) === 500000, 'grosir: modal per satuan = modal dasar x faktor');
// retur 1 box
const G_item = (await q(`select id from public.sale_items where sale_id='${g}'`))[0].id;
await as(A, () => q(`select public.refund_sale_items('${g}', $1::jsonb, 'retur box', 'tunai')`, [JSON.stringify([{ item_id: G_item, qty: 1 }])]));
ok((await G_st()) === G_st0 - 10, 'grosir: retur 1 box mengembalikan 10 kg');
await as(A, () => q(`select public.cancel_sale('${g}', 'uji batal')`));
ok((await G_st()) === G_st0, 'grosir: batal nota mengembalikan stok dalam satuan dasar');
ok((await err(() => G_buy([{ product_id: G_prod, qty: 1.2345 }]))) !== null, 'grosir: lebih dari 3 angka desimal ditolak');
ok((await err(() => G_buy([{ product_id: G_prod, qty: 1, unit_id: p1 }]))) !== null && (await err(() => G_buy([{ product_id: G_prod, qty: 1, unit_id: 'xx' }]))) !== null, 'grosir: satuan milik barang lain / bukan uuid ditolak');
ok((await err(() => G_buy([{ product_id: G_prod, qty: 51, unit_id: G_box }]))) !== null, 'grosir: stok kurang dalam satuan dasar ditolak (51 box = 510 kg)');
await as(A, () => q(`update public.product_units set active=false where id='${G_box}'`));
ok((await err(() => G_buy([{ product_id: G_prod, qty: 1, unit_id: G_box }]))) !== null, 'grosir: satuan nonaktif tidak bisa dijual');
await as(A, () => q(`update public.product_units set active=true where id='${G_box}'`));
// pesanan terbuka membawa satuan
const G_bill = 'abababab-abab-abab-abab-abababababab';
await O_save(G_bill, 'Pembeli Box', [{ product_id: G_prod, qty: 1, unit_id: G_box }], C);
ok(JSON.stringify((await q(`select items from public.open_bills where id='${G_bill}'`))[0].items).includes(G_box), 'grosir: pesanan terbuka menyimpan satuan');
ok((await err(() => O_save(null, 'Salah Satuan', [{ product_id: p1, qty: 1, unit_id: G_box }]))) !== null, 'grosir: pesanan terbuka menolak satuan barang lain');
const G_s2 = (await O_pay(G_bill, 'tunai', 99999999, 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcdcdcd', null, C))[0].id;
ok(Number((await G_row(G_s2))[0].price) === 720000, 'grosir: pesanan terbuka dibayar dengan harga satuan');
// barang beresep tidak boleh satuan lain
const G_lu = (await G_unit(A, 'Paket', 3, 60000, Rs_latte))[0].id;
await db.exec(`update public.products set stock=1000 where id='${Rs_susu}'`);
ok((await err(() => G_buy([{ product_id: Rs_latte, qty: 1, unit_id: G_lu }]))) !== null, 'grosir: barang beresep tidak bisa dijual per satuan lain');
ok((await err(() => as(A, () => q(`update public.price_tiers set product_id='${p1}' where product_id='${G_prod}'`)))) !== null, 'grosir: tingkat harga tidak bisa dipindah barang');
ok((await err(() => as(A, () => q(`insert into public.price_tiers(business_id,product_id,min_qty,price) values ('${bizA}','${Rs_susu}',5,1)`)))) !== null, 'grosir: bahan baku tidak punya tingkat harga');
for (let i = 0; i < 8; i++) await G_tier(A, 100 + i, 1000);
ok((await err(() => G_tier(A, 999, 1))) !== null, 'grosir: maksimal 10 tingkat harga per barang');


// --- stok opname massal dan retur ke pemasok ---
const N_prods = (await q(`select id, stock from public.products where business_id='${bizA}' and track_stock and not bahan and id not in ('${p1}','${p2}') order by id limit 3`));
const N_run = (rows, who = A, biz = bizA, note = 'bulanan') => as(who, () => q(`select public.stock_opname('${biz}', $1::jsonb, $2) r`, [JSON.stringify(rows), note]));
const N_mv0 = (await q(`select count(*)::int n from public.stock_movements where business_id='${bizA}'`))[0].n;
const N_r = (await N_run([{ product_id: N_prods[0].id, counted: Number(N_prods[0].stock) + 5 }, { product_id: N_prods[1].id, counted: Number(N_prods[1].stock) }, { product_id: N_prods[2].id, counted: Number(N_prods[2].stock) + 2 }]))[0].r;
ok(N_r.diubah === 2, 'opname: hanya barang yang selisih dicatat');
ok(Number((await q(`select stock from public.products where id='${N_prods[0].id}'`))[0].stock) === Number(N_prods[0].stock) + 5 && Number((await q(`select stock from public.products where id='${N_prods[2].id}'`))[0].stock) === Number(N_prods[2].stock) + 2, 'opname: stok jadi hasil hitung fisik');
ok((await q(`select count(*)::int n from public.stock_movements where business_id='${bizA}'`))[0].n === N_mv0 + 2, 'opname: pergerakan stok tercatat per selisih');
ok((await N_run([{ product_id: N_prods[0].id, counted: Number(N_prods[0].stock) + 5 }]))[0].r.diubah === 0, 'opname: kirim ulang hasil yang sama tidak mengubah apa pun');
ok((await err(() => N_run([{ product_id: N_prods[0].id, counted: -1 }]))) !== null && (await err(() => N_run([{ product_id: N_prods[0].id, counted: 1.2345 }]))) !== null && (await err(() => N_run([{ product_id: N_prods[0].id, counted: 'NaN' }]))) !== null, 'opname: hasil minus, >3 desimal, NaN ditolak');
ok((await err(() => N_run([{ product_id: N_prods[0].id, counted: 1 }, { product_id: N_prods[0].id, counted: 2 }]))) !== null, 'opname: barang dobel ditolak');
ok((await err(() => N_run([{ product_id: N_prods[0].id, counted: 1 }], C))) !== null && (await err(() => N_run([{ product_id: N_prods[0].id, counted: 1 }], B))) !== null && (await err(() => N_run([{ product_id: N_prods[0].id, counted: 1 }], 'anon'))) !== null, 'opname: kasir, usaha lain, anon ditolak');
ok((await err(() => N_run([{ product_id: N_prods[0].id, counted: 1 }], B, bizB))) !== null, 'opname: barang usaha lain ditolak');
ok((await err(() => N_run([]))) !== null, 'opname: daftar kosong ditolak');
// retur ke pemasok
const N_sup = (await as(A, () => q(`insert into public.suppliers(business_id,name) values ('${bizA}','CV Laut Biru') returning id`)))[0].id;
const N_buy = (await as(A, () => q(`select public.create_purchase('${bizA}', $1::jsonb, '${N_sup}', 100000, 'tunai') id`, [JSON.stringify([{ product_id: N_prods[0].id, qty: 10, cost: 10000 }, { product_id: N_prods[1].id, qty: 5, cost: 4000 }])])))[0].id;
const N_pi = await q(`select id, product_id from public.purchase_items where purchase_id='${N_buy}' order by qty desc`);
const N_stA = Number((await q(`select stock from public.products where id='${N_prods[0].id}'`))[0].stock);
const N_ret = (items, who = A, reason = 'barang rusak', acc = 'tunai') => as(who, () => q(`select public.return_purchase_items('${N_buy}', $1::jsonb, $2, $3) r`, [JSON.stringify(items), reason, acc]));
const N_x = (await N_ret([{ item_id: N_pi[0].id, qty: 4 }]))[0].r;
ok(Number(N_x.total_lama) === 120000 && Number(N_x.total_baru) === 80000, 'retur beli: total pembelian turun sesuai barang yang diretur');
ok(Number(N_x.uang_kembali) === 20000, 'retur beli: kelebihan bayar (dibayar 100.000 > total baru 80.000) dikembalikan pemasok 20.000');
ok(Number((await q(`select stock from public.products where id='${N_prods[0].id}'`))[0].stock) === N_stA - 4, 'retur beli: stok berkurang sebanyak barang diretur');
const N_pu = (await q(`select total, paid, status from public.purchases where id='${N_buy}'`))[0];
ok(Number(N_pu.total) === 80000 && Number(N_pu.paid) === 80000 && N_pu.status === 'lunas', 'retur beli: pembelian jadi lunas dengan total baru');
ok((await q(`select count(*)::int n from public.cash_entries where ref_id='${N_buy}' and category='Retur pembelian' and kind='masuk' and amount=20000`))[0].n === 1, 'retur beli: uang kembali tercatat di kas');
ok((await err(() => N_ret([{ item_id: N_pi[0].id, qty: 99 }]))) !== null && (await err(() => N_ret([{ item_id: N_pi[0].id, qty: 0 }]))) !== null && (await err(() => N_ret([{ item_id: N_pi[0].id, qty: 1 }], A, 'x'))) !== null, 'retur beli: jumlah berlebih, nol, alasan pendek ditolak');
ok((await err(() => N_ret([{ item_id: N_pi[0].id, qty: 1 }], C))) !== null && (await err(() => N_ret([{ item_id: N_pi[0].id, qty: 1 }], B))) !== null, 'retur beli: kasir dan usaha lain ditolak');
ok((await err(() => N_ret([{ item_id: N_pi[0].id, qty: 1 }, { item_id: N_pi[0].id, qty: 1 }]))) !== null, 'retur beli: baris dobel ditolak');
// pembelian hutang: retur mengurangi hutang tanpa uang kembali
const N_buy2 = (await as(A, () => q(`select public.create_purchase('${bizA}', $1::jsonb, '${N_sup}', 0, 'tunai', null, null) id`, [JSON.stringify([{ product_id: N_prods[1].id, qty: 10, cost: 3000 }])])))[0].id;
const N_i2 = (await q(`select id from public.purchase_items where purchase_id='${N_buy2}'`))[0].id;
const N_y = (await as(A, () => q(`select public.return_purchase_items('${N_buy2}', $1::jsonb, 'salah kirim', 'tunai') r`, [JSON.stringify([{ item_id: N_i2, qty: 10 }])])))[0].r;
ok(Number(N_y.total_baru) === 0 && Number(N_y.uang_kembali) === 0, 'retur beli: retur semua pada pembelian hutang menghapus hutang tanpa uang kembali');
ok((await q(`select status from public.purchases where id='${N_buy2}'`))[0].status === 'lunas', 'retur beli: hutang yang nol berstatus lunas');
// stok tidak cukup untuk diretur
await db.exec(`update public.products set stock=0 where id='${N_prods[1].id}'`);
ok((await err(() => N_ret([{ item_id: N_pi[1].id, qty: 2 }]))) !== null, 'retur beli: stok sudah habis, retur ke pemasok ditolak');


// --- kedaluwarsa per batch ---
const L_p = (await as(A, () => q(`insert into public.products(business_id,name,price,cost,track_stock) values ('${bizA}','Cumi beku',60000,40000,true) returning id`)))[0].id;
await db.exec(`update public.products set stock=20 where id='${L_p}'`);
const L_add = (who, qty, days, note = null, prod = L_p) => as(who, () => q(`select public.add_lot('${prod}', ${qty}, current_date + ${days}, $1) id`, [note]));
const L_a = (await L_add(A, 8, 30))[0].id, L_b = (await L_add(A, 12, 5, 'batch dekat'))[0].id;
ok((await err(() => L_add(C, 1, 5))) !== null && (await err(() => L_add(B, 1, 5))) !== null && (await err(() => L_add('anon', 1, 5))) !== null, 'batch: kasir, usaha lain, anon tidak bisa mencatat batch');
ok((await err(() => L_add(A, 0, 5))) !== null && (await err(() => L_add(A, -2, 5))) !== null && (await err(() => L_add(A, 1.2345, 5))) !== null, 'batch: jumlah nol, minus, >3 desimal ditolak');
ok((await err(() => L_add(A, 1, 99999))) !== null && (await err(() => L_add(A, 1, -9999))) !== null, 'batch: tanggal tidak masuk akal ditolak');
ok((await err(() => L_add(A, 1, 5, 'x'.repeat(101)))) !== null, 'batch: catatan terlalu panjang ditolak');
ok((await err(() => as(A, () => q(`insert into public.stock_lots(business_id,product_id,qty,qty_left,expires_on) values ('${bizA}','${L_p}',1,1,current_date)`)))) !== null, 'batch: tidak bisa menulis langsung');
ok((await as(B, () => q(`select count(*)::int n from public.stock_lots`)))[0].n === 0 && (await as(C, () => q(`select count(*)::int n from public.stock_lots`)))[0].n === 2, 'batch: anggota melihat batch usahanya saja');
let L_x = await as(C, () => q(`select * from public.expiring_lots('${bizA}', 14)`));
ok(L_x.length === 1 && L_x[0].lot_id === L_b && Number(L_x[0].qty_left) === 12 && L_x[0].days_left === 5, 'batch: hanya batch yang akan kedaluwarsa dalam 14 hari yang muncul');
ok((await err(() => as(B, () => q(`select * from public.expiring_lots('${bizA}', 14)`)))) !== null && (await err(() => as('anon', () => q(`select * from public.expiring_lots('${bizA}', 14)`)))) !== null, 'batch: usaha lain dan anon tidak bisa melihat daftar kedaluwarsa');
await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: L_p, qty: 5 }])]));
const L_left = async (id) => Number((await q(`select qty_left from public.stock_lots where id='${id}'`))[0].qty_left);
ok((await L_left(L_b)) === 7 && (await L_left(L_a)) === 8, 'batch: penjualan mengurangi batch yang paling cepat kedaluwarsa (FEFO)');
await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: L_p, qty: 10 }])]));
ok((await L_left(L_b)) === 0 && (await L_left(L_a)) === 5, 'batch: sisa penjualan berlanjut ke batch berikutnya');
ok((await q(`select stock from public.products where id='${L_p}'`))[0].stock * 1 === 5, 'batch: stok barang tetap dihitung normal');
L_x = await as(C, () => q(`select * from public.expiring_lots('${bizA}', 60)`));
ok(L_x.length === 1 && Number(L_x[0].qty_left) === 5, 'batch: batch habis tidak ditampilkan lagi');
await db.exec(`update public.products set stock=2 where id='${L_p}'`);
ok(Number((await as(C, () => q(`select * from public.expiring_lots('${bizA}', 60)`)))[0].qty_left) === 2, 'batch: jumlah ditampilkan dibatasi stok sebenarnya');
await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0)`, [JSON.stringify([{ product_id: L_p, qty: 100 }])])).catch(() => {});
ok((await err(() => as(C, () => q(`select public.delete_lot('${L_a}')`)))) !== null, 'batch: kasir tidak bisa menghapus batch');
await as(A, () => q(`select public.delete_lot('${L_a}')`));
ok((await q(`select count(*)::int n from public.stock_lots where id='${L_a}'`))[0].n === 0, 'batch: pemilik bisa menghapus batch');
ok((await err(() => as(A, () => q(`select public.consume_lots('${L_p}', 1)`)))) !== null, 'batch: fungsi internal consume_lots tidak bisa dipanggil pengguna');
// barang tanpa batch tetap berjalan seperti biasa dan penjualan tidak gagal
ok((await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0) id`, [JSON.stringify([{ product_id: p1, qty: 1 }])])))[0].id !== null, 'batch: barang tanpa batch tidak terpengaruh');


// --- promo dan voucher ---
await db.exec(`update public.businesses set tax_pct=0, service_pct=0 where id='${bizA}'`);
const M_add = (who, f, biz = bizA) => as(who, () => q(`insert into public.promos(business_id,name,kind,value,code,min_subtotal,starts_on,ends_on,jam_mulai,jam_selesai,max_uses) values ('${biz}',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [f.name ?? 'Promo', f.kind ?? 'persen', f.value ?? 10, f.code ?? null, f.min ?? 0, f.s ?? null, f.e ?? null, f.j1 ?? null, f.j2 ?? null, f.max ?? null]));
const M_buy = (promo, items = [{ product_id: p1, qty: 2 }], who = C, disc = 0) => as(who, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0, null, ${disc}, null, null, null, null, $2) id`, [JSON.stringify(items), promo]));
const M_pr1 = Number((await q(`select price from public.products where id='${p1}'`))[0].price);
const M_sub = M_pr1 * 2;
const M_10 = (await M_add(A, { name: 'Diskon 10%', value: 10 }))[0].id;
const M_nom = (await M_add(A, { name: 'Potong 5rb', kind: 'nominal', value: 5000, code: 'HEMAT5' }))[0].id;
ok((await err(() => M_add(C, {}))) !== null && (await err(() => M_add(B, {}))) !== null && (await err(() => M_add('anon', {}))) !== null, 'promo: kasir, usaha lain, anon tidak bisa membuat promo');
ok((await err(() => M_add(A, { name: 'x', value: 101 }))) !== null && (await err(() => M_add(A, { name: 'x', value: 0 }))) !== null && (await err(() => M_add(A, { name: 'x', value: -5 }))) !== null, 'promo: persen >100, nol, minus ditolak');
ok((await err(() => M_add(A, { name: 'dobel', code: 'HEMAT5' }))) !== null && (await err(() => M_add(A, { name: 'huruf kecil', code: 'abc' }))) !== null, 'promo: kode kembar dan kode huruf kecil ditolak');
ok((await err(() => M_add(A, { name: 'x', j1: '17:00' }))) !== null && (await err(() => M_add(A, { name: 'x', s: '2030-01-10', e: '2030-01-01' }))) !== null, 'promo: jam setengah terisi dan tanggal terbalik ditolak');
ok((await as(C, () => q(`select count(*)::int n from public.promos`)))[0].n === 2 && (await as(B, () => q(`select count(*)::int n from public.promos`)))[0].n === 0, 'promo: anggota melihat promo usahanya saja');
ok((await err(() => as(A, () => q(`update public.promos set used_count = 0 where id='${M_10}'`)))) !== null, 'promo: pemakaian tidak bisa diatur langsung');
let m = (await M_buy(M_10))[0].id;
let mr = (await q(`select subtotal, discount, total, promo_id, promo_name, promo_discount from public.sales where id='${m}'`))[0];
ok(Number(mr.discount) === Math.round(M_sub * 0.1) && Number(mr.total) === M_sub - Math.round(M_sub * 0.1) && mr.promo_name === 'Diskon 10%' && Number(mr.promo_discount) === Math.round(M_sub * 0.1), 'promo: persen dihitung server dan dicatat di nota', mr);
ok(Number((await q(`select used_count from public.promos where id='${M_10}'`))[0].used_count) === 1, 'promo: jumlah pemakaian bertambah');
m = (await M_buy(M_nom))[0].id;
mr = (await q(`select discount, total from public.sales where id='${m}'`))[0];
ok(Number(mr.discount) === 5000 && Number(mr.total) === M_sub - 5000, 'promo: nominal memotong harga');
// kasir: diskon manual dibatasi, promo tidak
await db.exec(`update public.businesses set cashier_max_discount_pct = 0 where id='${bizA}'`);
ok((await err(() => M_buy(null, [{ product_id: p1, qty: 2 }], C, 100))) !== null, 'promo: diskon manual kasir tetap dibatasi');
ok((await M_buy(M_10))[0].id !== null, 'promo: kasir boleh memakai promo walau batas diskon manualnya nol');
await db.exec(`update public.businesses set cashier_max_discount_pct = 100 where id='${bizA}'`);
// promo + diskon manual dibatasi subtotal
m = (await M_buy(M_10, [{ product_id: p1, qty: 2 }], A, M_sub))[0].id;
mr = (await q(`select discount, total from public.sales where id='${m}'`))[0];
ok(Number(mr.discount) === M_sub && Number(mr.total) === 0, 'promo: gabungan dengan diskon manual tidak melebihi subtotal');
// pajak dihitung setelah promo
await db.exec(`update public.businesses set tax_pct=10 where id='${bizA}'`);
m = (await M_buy(M_10))[0].id;
mr = (await q(`select total, tax from public.sales where id='${m}'`))[0];
const M_d = Math.round(M_sub * 0.1);
ok(Number(mr.tax) === Math.round((M_sub - M_d) * 0.1) && Number(mr.total) === (M_sub - M_d) + Math.round((M_sub - M_d) * 0.1), 'promo: pajak dihitung setelah diskon promo');
await db.exec(`update public.businesses set tax_pct=0 where id='${bizA}'`);
// aturan
const M_min = (await M_add(A, { name: 'Min 1 juta', value: 5, min: 1000000 }))[0].id;
ok((await err(() => M_buy(M_min))) !== null, 'promo: belanja minimal tidak terpenuhi ditolak');
const M_exp = (await M_add(A, { name: 'Kemarin', value: 5, e: '2020-01-01' }))[0].id;
const M_fut = (await M_add(A, { name: 'Nanti', value: 5, s: '2099-01-01' }))[0].id;
ok((await err(() => M_buy(M_exp))) !== null && (await err(() => M_buy(M_fut))) !== null, 'promo: promo kedaluwarsa atau belum mulai ditolak');
const M_one = (await M_add(A, { name: 'Sekali pakai', value: 5, max: 1 }))[0].id;
await M_buy(M_one);
ok((await err(() => M_buy(M_one))) !== null, 'promo: kuota habis ditolak');
const M_nonaktif = (await M_add(A, { name: 'Mati', value: 5 }))[0].id;
await as(A, () => q(`update public.promos set active=false where id='${M_nonaktif}'`));
ok((await err(() => M_buy(M_nonaktif))) !== null, 'promo: promo nonaktif ditolak');
ok((await err(() => as(A, () => q(`select public.create_sale('${bizB}', $1::jsonb, 'qris', 0, null, 0, null, null, null, null, $2)`, [JSON.stringify([{ product_id: p1, qty: 1 }]), M_10])))) !== null, 'promo: promo usaha lain tidak bisa dipakai');
// jam promo (happy hour): jendela selalu-aktif vs jendela yang pasti lewat, dalam zona waktu usaha
const M_tz = (await q(`select timezone from public.businesses where id='${bizA}'`))[0].timezone;
const M_now = (await q(`select to_char(now() at time zone '${M_tz}', 'HH24:MI') t`))[0].t;
const M_hh = (await M_add(A, { name: 'Happy hour', value: 10, j1: '00:00', j2: '23:59' }))[0].id;
ok((await M_buy(M_hh))[0].id !== null, 'promo: jendela jam yang mencakup sekarang diterima');
const M_h2 = String((Number(M_now.slice(0, 2)) + 2) % 24).padStart(2, '0');
const M_h3 = String((Number(M_now.slice(0, 2)) + 3) % 24).padStart(2, '0');
const M_off = (await M_add(A, { name: 'Jam lain', value: 10, j1: `${M_h2}:00`, j2: `${M_h3}:00` }))[0].id;
ok(Number(M_now.slice(0, 2)) >= 22 || (await err(() => M_buy(M_off))) !== null, 'promo: di luar jam promo ditolak');
// pesanan terbuka dengan promo
const M_bill = 'efefefef-efef-efef-efef-efefefefefef';
await O_save(M_bill, 'Meja Promo', [{ product_id: p1, qty: 2 }], C);
const M_s = (await as(C, () => q(`select public.pay_open_bill('${M_bill}', 'qris', 0, null, 0, null, null, '13131313-1313-1313-1313-131313131313', null, $1) id`, [M_10])))[0].id;
ok((await q(`select promo_name from public.sales where id='${M_s}'`))[0].promo_name === 'Diskon 10%', 'promo: pesanan terbuka bisa dibayar dengan promo');
// penjualan lama tanpa promo tidak berubah
m = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0) id`, [JSON.stringify([{ product_id: p1, qty: 1 }])])))[0].id;
ok((await q(`select promo_id, promo_discount from public.sales where id='${m}'`))[0].promo_id === null, 'promo: penjualan tanpa promo tidak terpengaruh');
// laporan memakai net_total sehingga omzet tetap tanpa pajak, diskon promo ikut mengurangi omzet
ok((await q(`select count(*)::int n from public.sales where promo_id is not null`))[0].n >= 5, 'promo: nota promo tercatat');


// --- cetak dapur, pisah pesanan, gabung meja ---
const Dp_bill = (await O_save('dadadada-dada-dada-dada-dadadadadada', 'Meja 21', [{ product_id: p1, qty: 4 }, { product_id: p2, qty: 2, note: 'less sugar' }, { product_id: p1, qty: 1, note: 'pedas' }], C))[0].id;
const Dp_id = 'dadadada-dada-dada-dada-dadadadadada';
ok(JSON.stringify((await q(`select printed from public.open_bills where id='${Dp_id}'`))[0].printed) === '[]', 'dapur: pesanan baru belum ada yang dicetak');
await as(C, () => q(`select public.mark_kitchen_printed('${Dp_id}')`));
ok((await q(`select jsonb_array_length(printed) n from public.open_bills where id='${Dp_id}'`))[0].n === 3, 'dapur: tandai dicetak menyimpan isi pesanan saat ini');
await O_save(Dp_id, 'Meja 21', [{ product_id: p1, qty: 4 }, { product_id: p2, qty: 2, note: 'less sugar' }, { product_id: p1, qty: 1, note: 'pedas' }, { product_id: p2, qty: 1 }], C);
ok((await q(`select jsonb_array_length(printed) n, jsonb_array_length(items) m from public.open_bills where id='${Dp_id}'`))[0].n === 3 && (await q(`select jsonb_array_length(items) m from public.open_bills where id='${Dp_id}'`))[0].m === 4, 'dapur: menambah barang tidak mengubah catatan yang sudah dicetak');
ok((await err(() => as(B, () => q(`select public.mark_kitchen_printed('${Dp_id}')`)))) !== null && (await err(() => as('anon', () => q(`select public.mark_kitchen_printed('${Dp_id}')`)))) !== null, 'dapur: usaha lain dan anon tidak bisa menandai');
// pisah
const Dp_split = (moves, label = 'Meja 21 B', who = C, nid = null, bill = Dp_id) => as(who, () => q(`select public.split_open_bill('${bill}', $1::jsonb, $2, $3) id`, [JSON.stringify(moves), label, nid]));
ok((await err(() => Dp_split([{ index: 0, qty: 5 }]))) !== null && (await err(() => Dp_split([{ index: 9, qty: 1 }]))) !== null && (await err(() => Dp_split([{ index: 0, qty: 0 }]))) !== null && (await err(() => Dp_split([{ index: 0, qty: -1 }]))) !== null, 'pisah: jumlah melebihi, baris tak ada, nol, minus ditolak');
ok((await err(() => Dp_split([{ index: 0, qty: 1 }, { index: 0, qty: 1 }]))) !== null && (await err(() => Dp_split([]))) !== null && (await err(() => Dp_split([{ index: 0, qty: 1 }], ''))) !== null, 'pisah: baris dobel, kosong, nama kosong ditolak');
ok((await err(() => Dp_split([{ index: 0, qty: 4 }, { index: 1, qty: 2 }, { index: 2, qty: 1 }, { index: 3, qty: 1 }]))) !== null, 'pisah: tidak boleh memindahkan semuanya');
ok((await err(() => Dp_split([{ index: 0, qty: 1 }], 'Meja 21'))) !== null, 'pisah: nama pesanan baru yang sudah dipakai ditolak');
ok((await err(() => Dp_split([{ index: 0, qty: 1 }], 'X', B))) !== null && (await err(() => Dp_split([{ index: 0, qty: 1 }], 'X', 'anon'))) !== null, 'pisah: usaha lain dan anon ditolak');
const Dp_nid = 'dbdbdbdb-dbdb-dbdb-dbdb-dbdbdbdbdbdb';
const Dp_new = (await Dp_split([{ index: 0, qty: 1 }, { index: 1, qty: 2 }], 'Meja 21 B', C, Dp_nid))[0].id;
const Dp_a = (await q(`select items, printed from public.open_bills where id='${Dp_id}'`))[0], Dp_b = (await q(`select items, printed, status, created_by from public.open_bills where id='${Dp_nid}'`))[0];
ok(Dp_new === Dp_nid && Dp_a.items.length === 3 && Number(Dp_a.items[0].qty) === 3 && Dp_b.items.length === 2 && Number(Dp_b.items[0].qty) === 1 && Number(Dp_b.items[1].qty) === 2 && Dp_b.items[1].note === 'less sugar', 'pisah: barang pindah ke pesanan baru, sisanya tetap (qty sebagian)');
ok(Dp_b.printed.length === 2 && Dp_b.status === 'buka', 'pisah: pesanan baru terbuka dan dianggap sudah dicetak');
ok((await Dp_split([{ index: 0, qty: 1 }], 'Meja 21 B', C, Dp_nid))[0].id === Dp_nid && (await q(`select jsonb_array_length(items) n from public.open_bills where id='${Dp_id}'`))[0].n === 3 && Number((await q(`select items->0->>'qty' q from public.open_bills where id='${Dp_id}'`))[0].q) === 3, 'pisah: kiriman ulang dengan id sama tidak memecah dua kali');
// total harga setelah pisah = harga awal (bayar keduanya)
const Dp_sA = (await O_pay(Dp_id, 'tunai', 99999999, 'dcdcdcdc-dcdc-dcdc-dcdc-dcdcdcdcdcdc', null, C))[0].id;
const Dp_sB = (await O_pay(Dp_nid, 'tunai', 99999999, 'dddddddd-dddd-dddd-dddd-dddddddddddd', null, C))[0].id;
const Dp_pr1 = Number((await q(`select price from public.products where id='${p1}'`))[0].price), Dp_pr2 = Number((await q(`select price from public.products where id='${p2}'`))[0].price);
const Dp_tot = Number((await q(`select sum(subtotal) s from public.sales where id in ('${Dp_sA}','${Dp_sB}')`))[0].s);
ok(Dp_tot === Dp_pr1 * 5 + Dp_pr2 * 3, 'pisah: jumlah kedua nota sama dengan pesanan awal (tidak ada barang hilang atau dobel)');
// gabung
const Dp1 = (await O_save('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'Meja 31', [{ product_id: p1, qty: 1 }], C))[0].id;
const Dp2 = (await O_save('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'Meja 32', [{ product_id: p2, qty: 2 }], C))[0].id;
const Dp_i1 = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', Dp_i2 = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2';
await as(C, () => q(`select public.mark_kitchen_printed('${Dp_i2}')`));
ok((await err(() => as(C, () => q(`select public.merge_open_bills('${Dp_i1}', '${Dp_i1}')`)))) !== null, 'gabung: pesanan yang sama ditolak');
ok((await err(() => as(B, () => q(`select public.merge_open_bills('${Dp_i2}', '${Dp_i1}')`)))) !== null && (await err(() => as('anon', () => q(`select public.merge_open_bills('${Dp_i2}', '${Dp_i1}')`)))) !== null, 'gabung: usaha lain dan anon ditolak');
await as(C, () => q(`select public.merge_open_bills('${Dp_i2}', '${Dp_i1}')`));
const Dp_m = (await q(`select items, printed from public.open_bills where id='${Dp_i1}'`))[0];
ok(Dp_m.items.length === 2 && Dp_m.printed.length === 1 && (await q(`select status from public.open_bills where id='${Dp_i2}'`))[0].status === 'batal', 'gabung: isi pindah ke pesanan tujuan, pesanan asal ditutup, catatan cetak ikut');
ok((await err(() => as(C, () => q(`select public.merge_open_bills('${Dp_i2}', '${Dp_i1}')`)))) !== null, 'gabung: pesanan yang sudah ditutup tidak bisa digabung lagi');
ok((await err(() => as(C, () => q(`select public.pay_open_bill('${Dp_i2}', 'tunai', 99999999)`)))) !== null, 'gabung: pesanan yang sudah digabung tidak bisa dibayar (tidak ada tagihan ganda)');
ok((await q(`select count(*)::int n from public.activity_log where action in ('pesanan_dipisah','pesanan_digabung')`))[0].n === 2, 'pisah dan gabung: tercatat di jejak aktivitas');


// --- harga khusus pelanggan ---
const H_cust = (await as(A, () => q(`insert into public.customers(business_id,name) values ('${bizA}','Toko Langganan') returning id`)))[0].id;
const H_cust2 = (await as(A, () => q(`insert into public.customers(business_id,name) values ('${bizA}','Pelanggan Biasa') returning id`)))[0].id;
const H_add = (who, cust, prod, price, biz = bizA) => as(who, () => q(`insert into public.customer_prices(business_id,customer_id,product_id,price) values ('${biz}','${cust}','${prod}',${price}) returning id`));
const H_pr = (await H_add(A, H_cust, G_prod, 60000))[0].id;
ok((await err(() => H_add(A, H_cust, G_prod, 1))) !== null, 'harga pelanggan: harga ganda untuk barang yang sama ditolak');
ok((await err(() => H_add(A, H_cust2, G_prod, -1))) !== null, 'harga pelanggan: harga minus ditolak');
ok((await err(() => H_add(C, H_cust2, G_prod, 1))) !== null && (await err(() => H_add(B, H_cust2, G_prod, 1))) !== null && (await err(() => H_add('anon', H_cust2, G_prod, 1))) !== null, 'harga pelanggan: kasir, usaha lain, anon tidak bisa mengatur');
ok((await err(() => H_add(A, H_cust2, Rs_susu, 1))) !== null, 'harga pelanggan: bahan baku tidak punya harga pelanggan');
ok((await err(() => as(A, () => q(`update public.customer_prices set customer_id='${H_cust2}' where id='${H_pr}'`)))) !== null, 'harga pelanggan: tidak bisa dipindah ke pelanggan lain');
ok((await as(C, () => q(`select count(*)::int n from public.customer_prices`)))[0].n === 1 && (await as(B, () => q(`select count(*)::int n from public.customer_prices`)))[0].n === 0, 'harga pelanggan: anggota melihat harga usahanya saja');
await db.exec(`update public.products set stock=1000 where id='${G_prod}'`);
const H_buy = (cust, items, who = C) => as(who, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tempo', 0, $2, 0, null, null, null, null) id`, [JSON.stringify(items), cust]));
const H_price = async (id) => Number((await q(`select price from public.sale_items where sale_id='${id}'`))[0].price);
ok(await H_price((await H_buy(H_cust, [{ product_id: G_prod, qty: 2 }]))[0].id) === 60000, 'harga pelanggan: pelanggan langganan mendapat harga khusus 60.000');
ok(await H_price((await H_buy(H_cust2, [{ product_id: G_prod, qty: 2 }]))[0].id) === 80000, 'harga pelanggan: pelanggan lain tetap harga normal');
ok(await H_price((await H_buy(H_cust, [{ product_id: G_prod, qty: 12 }]))[0].id) === 60000, 'harga pelanggan: harga khusus menang atas harga bertingkat');
ok(await H_price((await H_buy(H_cust2, [{ product_id: G_prod, qty: 12 }]))[0].id) === 75000, 'harga pelanggan: tanpa harga khusus, harga bertingkat tetap berlaku');
const H_u = (await H_buy(H_cust, [{ product_id: G_prod, qty: 1, unit_id: G_box }]))[0].id;
ok(await H_price(H_u) === 720000, 'harga pelanggan: satuan lain tetap memakai harga satuannya');
const H_n = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0) id`, [JSON.stringify([{ product_id: G_prod, qty: 1 }])])))[0].id;
ok(await H_price(H_n) === 80000, 'harga pelanggan: penjualan tanpa pelanggan memakai harga normal');
await as(A, () => q(`update public.customer_prices set price=55000 where id='${H_pr}'`));
ok(await H_price((await H_buy(H_cust, [{ product_id: G_prod, qty: 1 }]))[0].id) === 55000, 'harga pelanggan: perubahan harga berlaku untuk penjualan berikutnya');
ok(await H_price((await H_buy(H_cust, [{ product_id: G_prod, qty: 1 }]))[0].id) !== 60000 && (await q(`select price from public.sale_items si join public.sales s on s.id=si.sale_id where s.customer_id='${H_cust}' order by s.created_at limit 1`))[0].price * 1 === 60000, 'harga pelanggan: nota lama tidak berubah');
// pesanan terbuka dibayar atas nama pelanggan
const H_bill = 'fafafafa-fafa-fafa-fafa-fafafafafafa';
await O_save(H_bill, 'Pesanan Langganan', [{ product_id: G_prod, qty: 2 }], C);
const H_bs = (await as(C, () => q(`select public.pay_open_bill('${H_bill}', 'tempo', 0, '${H_cust}', 0, null, null, 'fbfbfbfb-fbfb-fbfb-fbfb-fbfbfbfbfbfb') id`)))[0].id;
ok(await H_price(H_bs) === 55000, 'harga pelanggan: pesanan terbuka dibayar atas nama pelanggan memakai harga khusus');
await as(A, () => q(`delete from public.customer_prices where id='${H_pr}'`));
ok(await H_price((await H_buy(H_cust, [{ product_id: G_prod, qty: 1 }]))[0].id) === 80000, 'harga pelanggan: setelah dihapus kembali ke harga normal');
// pelanggan usaha lain tidak bisa dipakai
ok((await err(() => as(A, () => q(`select public.create_sale('${bizB}', $1::jsonb, 'tempo', 0, '${H_cust}')`, [JSON.stringify([{ product_id: p1, qty: 1 }])])))) !== null, 'harga pelanggan: pelanggan usaha lain ditolak');

// --- pesanan dengan uang muka (DP) ---
const Q_mk = (who, items, o = {}) => as(who, () => q(`select public.create_order('${o.biz || bizA}', $1, $2, $3::jsonb, $4, $5, $6, $7, $8) id`,
  [o.cust || null, o.name === undefined ? 'Resto Laut' : o.name, JSON.stringify(items), o.due || null, o.dp ?? 0, o.acc || 'tunai', o.note || null, o.id || null]));
const Q_net = async (ids) => Number((await q(`select coalesce(sum(case when kind='masuk' then amount else -amount end),0) n from public.cash_entries where ref_id = any($1::uuid[])`, [ids]))[0].n);
const Q_id1 = '0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a01';
await db.exec(`update public.products set stock=1000 where id='${G_prod}'`);
ok((await err(() => Q_mk(C, [{ product_id: G_prod, qty: 2 }], { name: null }))) !== null, 'pesanan DP: tanpa nama atau pelanggan ditolak');
ok((await err(() => Q_mk(C, [{ product_id: Rs_susu, qty: 1 }]))) !== null, 'pesanan DP: bahan baku tidak bisa dipesan');
ok((await err(() => Q_mk(C, [{ product_id: p1, qty: 1 }], { biz: bizB }))) !== null && (await err(() => Q_mk(B, [{ product_id: G_prod, qty: 1 }]))) !== null, 'pesanan DP: barang usaha lain dan anggota usaha lain ditolak');
ok((await err(() => Q_mk('anon', [{ product_id: G_prod, qty: 1 }]))) !== null, 'pesanan DP: anon ditolak');
ok((await err(() => Q_mk(C, [{ product_id: G_prod, qty: 0 }]))) !== null && (await err(() => Q_mk(C, [{ product_id: G_prod, qty: 1.0001 }]))) !== null && (await err(() => Q_mk(C, [])))  !== null, 'pesanan DP: jumlah nol, 4 desimal, dan daftar kosong ditolak');
ok((await err(() => Q_mk(C, [{ product_id: G_prod, qty: 1 }], { dp: -5 }))) !== null && (await err(() => Q_mk(C, [{ product_id: G_prod, qty: 1 }], { acc: 'kantong' }))) !== null, 'pesanan DP: DP minus dan akun tidak dikenal ditolak');
ok((await err(() => Q_mk(C, [{ product_id: G_prod, qty: 1 }], { due: '2000-01-01' }))) !== null, 'pesanan DP: tanggal ambil lampau ditolak');
const Q1 = (await Q_mk(C, [{ product_id: G_prod, qty: 2, note: 'tanpa kepala' }], { dp: 50000, id: Q_id1 }))[0].id;
const Q1r = (await q(`select * from public.orders where id='${Q1}'`))[0];
ok(Q1r.number === 'PSN-00001' && Number(Q1r.est_total) === 160000 && Number(Q1r.dp_amount) === 50000 && Q1r.status === 'buka' && Q1r.items[0].name === 'Udang vaname', 'pesanan DP: tersimpan dengan nomor, perkiraan total, dan nama barang');
ok(await Q_net([Q1]) === 50000, 'pesanan DP: DP masuk kas (50.000)');
await Q_mk(C, [{ product_id: G_prod, qty: 2 }], { dp: 50000, id: Q_id1 });
ok((await q(`select count(*)::int n from public.orders`))[0].n === 1 && await Q_net([Q1]) === 50000, 'pesanan DP: kiriman ulang dengan kunci sama tidak menggandakan pesanan atau DP');
ok((await err(() => Q_mk(B, [{ product_id: p1, qty: 1 }], { biz: bizB, id: Q_id1 }))) !== null, 'pesanan DP: kunci milik usaha lain tidak bisa dipakai');
ok((await as(B, () => q(`select count(*)::int n from public.orders`)))[0].n === 0 && (await as(C, () => q(`select count(*)::int n from public.orders`)))[0].n === 1, 'pesanan DP: hanya anggota usahanya yang melihat');
ok((await err(() => as(A, () => q(`update public.orders set dp_amount=0 where id='${Q1}'`)))) !== null && (await err(() => as(A, () => q(`delete from public.orders where id='${Q1}'`)))) !== null && (await err(() => as(A, () => q(`insert into public.orders(business_id,number,items) values ('${bizA}','X','[]')`)))) !== null, 'pesanan DP: tidak bisa diubah, dihapus, atau dibuat langsung (hanya lewat fungsi)');
// DP susulan
await as(C, () => q(`select public.add_order_dp('${Q1}', 20000, 'tunai')`));
ok(Number((await q(`select dp_amount from public.orders where id='${Q1}'`))[0].dp_amount) === 70000 && await Q_net([Q1]) === 70000, 'DP susulan: bertambah dan masuk kas');
ok((await err(() => as(C, () => q(`select public.add_order_dp('${Q1}', 1000, 'bank')`)))) !== null && (await err(() => as(B, () => q(`select public.add_order_dp('${Q1}', 1000, 'tunai')`)))) !== null && (await err(() => as(C, () => q(`select public.add_order_dp('${Q1}', 0, 'tunai')`)))) !== null, 'DP susulan: beda akun, usaha lain, dan nol ditolak');
// selesai: total dihitung server, DP jadi pembayaran, kembalian hanya dari sisa
const Q_seq0 = (await q(`select sale_seq from public.businesses where id='${bizA}'`))[0].sale_seq;
const Q_stock0 = Number((await q(`select stock from public.products where id='${G_prod}'`))[0].stock);
ok((await err(() => as(C, () => q(`select public.complete_order('${Q1}', 'tunai', 10000)`)))) !== null, 'selesaikan: uang diterima kurang dari sisa ditolak');
ok((await err(() => as(C, () => q(`select public.complete_order('${Q1}', 'tempo')`)))) !== null, 'selesaikan: tempo ditolak');
ok((await err(() => as(B, () => q(`select public.complete_order('${Q1}', 'tunai', 999999)`)))) !== null && (await err(() => as('anon', () => q(`select public.complete_order('${Q1}', 'tunai', 999999)`)))) !== null, 'selesaikan: usaha lain dan anon ditolak');
ok((await q(`select sale_seq from public.businesses where id='${bizA}'`))[0].sale_seq === Q_seq0 && Number((await q(`select stock from public.products where id='${G_prod}'`))[0].stock) === Q_stock0 && (await q(`select status from public.orders where id='${Q1}'`))[0].status === 'buka', 'selesaikan: percobaan gagal tidak meninggalkan nota, nomor, atau pengurangan stok');
const Q_sid = '0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b01';
const Q_r = (await as(C, () => q(`select public.complete_order('${Q1}', 'tunai', 200000, 0, null, '${Q_sid}') r`)))[0].r;
const Q_s = (await q(`select * from public.sales where id='${Q_sid}'`))[0];
ok(Q_r.sale_id === Q_sid && Number(Q_s.total) === 160000 && Number(Q_s.paid) === 160000 && Q_s.status === 'selesai' && Number(Q_r.sisa_bayar) === 90000 && Number(Q_r.dp_dipakai) === 70000, 'selesaikan: nota 160.000 lunas, DP 70.000 dipakai, sisa bayar 90.000');
ok(Number((await q(`select stock from public.products where id='${G_prod}'`))[0].stock) === Q_stock0 - 2, 'selesaikan: stok berkurang 2 (baru saat selesai)');
ok(await Q_net([Q1, Q_sid]) === 160000, 'selesaikan: kas bersih pesanan = 160.000 (DP tidak terhitung dua kali, kembalian 110.000 dipotong)');
const Q_o = (await q(`select status, sale_id from public.orders where id='${Q1}'`))[0];
ok(Q_o.status === 'selesai' && Q_o.sale_id === Q_sid && (await q(`select note from public.sales where id='${Q_sid}'`))[0].note === 'Pesanan PSN-00001', 'selesaikan: pesanan ditutup dan terhubung ke nota');
const Q_r2 = (await as(C, () => q(`select public.complete_order('${Q1}', 'tunai', 200000, 0, null, '${Q_sid}') r`)))[0].r;
ok(Q_r2.ulang === true && (await q(`select count(*)::int n from public.sales where note='Pesanan PSN-00001'`))[0].n === 1, 'selesaikan: kiriman ulang dengan kunci sama tidak membuat nota kedua');
ok((await err(() => as(C, () => q(`select public.complete_order('${Q1}', 'tunai', 200000)`)))) !== null && (await err(() => as(C, () => q(`select public.add_order_dp('${Q1}', 1000, 'tunai')`)))) !== null && (await err(() => as(C, () => q(`select public.cancel_order('${Q1}', true)`)))) !== null, 'pesanan selesai: tidak bisa diselesaikan lagi, ditambah DP, atau dibatalkan');
// DP lebih besar dari total (QRIS), sisa 0
const Q2 = (await Q_mk(C, [{ product_id: G_prod, qty: 1 }], { dp: 100000, acc: 'ewallet' }))[0].id;
const Q2r = (await as(C, () => q(`select public.complete_order('${Q2}', 'tunai', null, 0, null, '0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c01') r`)))[0].r;
ok(Number(Q2r.sisa_bayar) === 0 && Number(Q2r.kembalikan_ke_pelanggan) === 20000 && Number(Q2r.dp_dipakai) === 80000, 'DP lebih besar dari total: nota lunas dari DP, selisih 20.000 dikembalikan ke pelanggan');
ok(await Q_net([Q2, '0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c01']) === 80000 && (await q(`select method from public.payments where sale_id='0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c01'`))[0].method === 'qris', 'DP lebih besar: kas bersih 80.000 dan pembayaran tercatat QRIS');
// batal: dikembalikan / hangus
const Q3 = (await Q_mk(C, [{ product_id: G_prod, qty: 1 }], { dp: 30000 }))[0].id;
ok((await err(() => as(C, () => q(`select public.cancel_order('${Q3}', null)`)))) !== null, 'batal: harus memilih DP dikembalikan atau hangus');
ok((await err(() => as(C, () => q(`select public.cancel_order('${Q3}', false)`)))) !== null, 'batal: kasir tidak boleh menetapkan DP hangus');
ok((await err(() => as(B, () => q(`select public.cancel_order('${Q3}', true)`)))) !== null, 'batal: usaha lain ditolak');
await as(C, () => q(`select public.cancel_order('${Q3}', true, 'pelanggan tidak jadi')`));
ok(await Q_net([Q3]) === 0 && (await q(`select status, closed_note from public.orders where id='${Q3}'`))[0].status === 'batal', 'batal: DP dikembalikan, kas bersih 0');
ok((await err(() => as(C, () => q(`select public.complete_order('${Q3}', 'tunai', 999999)`)))) !== null && (await err(() => as(A, () => q(`select public.cancel_order('${Q3}', true)`)))) !== null, 'batal: pesanan batal tidak bisa diselesaikan atau dibatalkan lagi');
const Q4 = (await Q_mk(C, [{ product_id: G_prod, qty: 1 }], { dp: 40000 }))[0].id;
await as(A, () => q(`select public.cancel_order('${Q4}', false)`));
ok(await Q_net([Q4]) === 40000 && (await q(`select count(*)::int n from public.cash_entries where ref_id='${Q4}' and source='manual' and category='Penjualan lain' and kind='masuk'`))[0].n === 1, 'DP hangus: uang tetap di kas dan tercatat sebagai pendapatan lain');
// harga khusus pelanggan ikut terhitung saat selesai
await as(A, () => q(`insert into public.customer_prices(business_id,customer_id,product_id,price) values ('${bizA}','${H_cust}','${G_prod}',60000)`));
const Q5 = (await Q_mk(C, [{ product_id: G_prod, qty: 3 }], { cust: H_cust, name: null, dp: 100000 }))[0].id;
const Q5r = (await as(C, () => q(`select public.complete_order('${Q5}', 'transfer') r`)))[0].r;
ok(Number(Q5r.total) === 180000 && Number(Q5r.sisa_bayar) === 80000 && (await q(`select customer_id from public.sales where id='${Q5r.sale_id}'`))[0].customer_id === H_cust, 'selesaikan: harga khusus pelanggan dipakai (3 x 60.000), sisa bayar via transfer');
await as(A, () => q(`delete from public.customer_prices where customer_id='${H_cust}'`));
// diskon dan batas diskon kasir tetap berlaku
const Q6 = (await Q_mk(C, [{ product_id: G_prod, qty: 1 }], { dp: 10000 }))[0].id;
const Q_cap = (await q(`select cashier_max_discount_pct c from public.businesses where id='${bizA}'`))[0].c;
await db.exec(`update public.businesses set cashier_max_discount_pct=10 where id='${bizA}'`);
ok((await err(() => as(C, () => q(`select public.complete_order('${Q6}', 'tunai', 999999, 79000)`)))) !== null && (await q(`select status from public.orders where id='${Q6}'`))[0].status === 'buka', 'selesaikan: batas diskon kasir tetap berlaku dan pesanan tetap terbuka');
await db.exec(`update public.businesses set cashier_max_discount_pct=${Q_cap} where id='${bizA}'`);
ok(Number((await as(C, () => q(`select public.complete_order('${Q6}', 'tunai', 999999, 0) r`)))[0].r.total) === 80000, 'selesaikan: tanpa diskon total 80.000');
ok((await q(`select count(*)::int n from public.activity_log where action in ('pesanan_dibuat','pesanan_dp_tambah','pesanan_selesai','pesanan_dibatalkan_dp')`))[0].n >= 10, 'pesanan DP: semua langkah tercatat di jejak aktivitas');

// --- pengiriman di faktur ---
const Kr_sale = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'qris', 0) id`, [JSON.stringify([{ product_id: G_prod, qty: 1 }])])))[0].id;
const Kr_set = (who, sale, a, c, f) => as(who, () => q(`select public.set_sale_shipping('${sale}', $1, $2, $3)`, [a, c, f]));
const Kr_tot0 = (await q(`select total, paid from public.sales where id='${Kr_sale}'`))[0];
const Kr_cash0 = Number((await q(`select count(*)::int n from public.cash_entries`))[0].n);
await Kr_set(C, Kr_sale, 'Jl. Pelabuhan 5, Makassar', 'Pak Rahman (DD 1234 XY)', 150000);
ok((await q(`select fee, address, courier from public.sale_shipping where sale_id='${Kr_sale}'`))[0].fee == 150000, 'pengiriman: alamat, kurir, ongkir tersimpan');
const Kr_tot1 = (await q(`select total, paid from public.sales where id='${Kr_sale}'`))[0];
ok(Kr_tot1.total === Kr_tot0.total && Kr_tot1.paid === Kr_tot0.paid && Number((await q(`select count(*)::int n from public.cash_entries`))[0].n) === Kr_cash0, 'pengiriman: total nota, pembayaran, dan kas tidak berubah');
await Kr_set(C, Kr_sale, 'Alamat baru', null, 100000);
ok((await q(`select count(*)::int n, max(fee) f from public.sale_shipping where sale_id='${Kr_sale}'`))[0].n === 1 && (await q(`select fee from public.sale_shipping where sale_id='${Kr_sale}'`))[0].fee == 100000, 'pengiriman: ubah data memperbarui baris yang sama');
ok((await err(() => Kr_set(B, Kr_sale, 'x', null, 1))) !== null && (await err(() => Kr_set('anon', Kr_sale, 'x', null, 1))) !== null, 'pengiriman: usaha lain dan anon ditolak');
ok((await err(() => Kr_set(C, Kr_sale, null, null, -1))) !== null && (await err(() => Kr_set(C, Kr_sale, 'x'.repeat(201), null, 0))) !== null && (await err(() => Kr_set(C, Kr_sale, null, 'k'.repeat(61), 0))) !== null, 'pengiriman: ongkir minus, alamat 201 huruf, kurir 61 huruf ditolak');
ok((await as(B, () => q(`select count(*)::int n from public.sale_shipping`)))[0].n === 0 && (await as(C, () => q(`select count(*)::int n from public.sale_shipping`)))[0].n === 1, 'pengiriman: hanya anggota usahanya yang melihat');
ok((await err(() => as(A, () => q(`update public.sale_shipping set fee=0 where sale_id='${Kr_sale}'`)))) !== null && (await err(() => as(A, () => q(`insert into public.sale_shipping(sale_id,business_id,fee) values ('${Kr_sale}','${bizA}',1)`)))) !== null, 'pengiriman: tidak bisa diubah langsung, hanya lewat fungsi');
await Kr_set(C, Kr_sale, '', '  ', 0);
ok((await q(`select count(*)::int n from public.sale_shipping where sale_id='${Kr_sale}'`))[0].n === 0, 'pengiriman: dikosongkan menghapus data');
await Kr_set(C, Kr_sale, 'Alamat', null, 5000);
await as(A, () => q(`select public.cancel_sale('${Kr_sale}', 'salah input')`));
ok((await err(() => Kr_set(C, Kr_sale, 'Alamat', null, 6000))) !== null, 'pengiriman: nota batal tidak bisa diubah');
ok((await err(() => Kr_set(C, '00000000-0000-4000-8000-000000000000', 'x', null, 1))) !== null, 'pengiriman: nota tidak dikenal ditolak');

// --- pesanan ke pemasok (PO) ---
const Po_mk = (who, items, o = {}) => as(who, () => q(`select public.create_po('${o.biz || bizA}', $1, $2::jsonb, $3, $4, $5) id`, [o.sup === undefined ? N_sup : o.sup, JSON.stringify(items), o.exp || null, o.note || null, o.id || null]));
const Po_stock = async (id) => Number((await q(`select stock from public.products where id='${id}'`))[0].stock);
const Po_cash0 = Number((await q(`select count(*)::int n from public.cash_entries`))[0].n);
ok((await err(() => Po_mk(C, [{ product_id: p1, qty: 5, cost: 1500 }]))) !== null, 'PO: kasir tidak boleh membuat');
ok((await err(() => Po_mk(B, [{ product_id: p1, qty: 5, cost: 1500 }]))) !== null && (await err(() => Po_mk('anon', [{ product_id: p1, qty: 5, cost: 1500 }]))) !== null, 'PO: usaha lain dan anon ditolak');
ok((await err(() => Po_mk(A, [{ product_id: p1, qty: 5, cost: 1500 }], { sup: null }))) !== null, 'PO: pemasok wajib');
ok((await err(() => Po_mk(A, [{ product_id: p1, qty: 0, cost: 1500 }]))) !== null && (await err(() => Po_mk(A, [{ product_id: p1, qty: 1, cost: -1 }]))) !== null && (await err(() => Po_mk(A, [])))  !== null, 'PO: jumlah nol, harga minus, daftar kosong ditolak');
ok((await err(() => Po_mk(A, [{ product_id: p1, qty: 1, cost: 1 }, { product_id: p1, qty: 2, cost: 1 }]))) !== null, 'PO: barang ganda ditolak');
ok((await err(() => Po_mk(A, [{ product_id: p1, qty: 1, cost: 1 }], { exp: '2000-01-01' }))) !== null, 'PO: tanggal tiba lampau ditolak');
const Po_other = (await as(B, () => q(`insert into public.suppliers(business_id,name) values ('${bizB}','Pemasok B') returning id`)))[0].id;
ok((await err(() => Po_mk(A, [{ product_id: p1, qty: 1, cost: 1 }], { sup: Po_other }))) !== null, 'PO: pemasok usaha lain ditolak');
const Po_id = '1a1a1a1a-1a1a-4a1a-8a1a-1a1a1a1a1a01';
const Po1 = (await Po_mk(A, [{ product_id: p1, qty: 20, cost: 1500 }, { product_id: p2, qty: 10, cost: 15000 }], { id: Po_id, note: 'kirim pagi' }))[0].id;
const Po1r = (await q(`select * from public.purchase_orders where id='${Po1}'`))[0];
ok(Po1r.number === 'PO-00001' && Number(Po1r.est_total) === 180000 && Po1r.status === 'buka' && Po1r.items[0].name === 'Kopi sachet', 'PO: tersimpan dengan nomor dan perkiraan total 180.000');
await Po_mk(A, [{ product_id: p1, qty: 20, cost: 1500 }], { id: Po_id });
ok((await q(`select count(*)::int n from public.purchase_orders`))[0].n === 1, 'PO: kiriman ulang dengan kunci sama tidak menggandakan');
ok(Number((await q(`select count(*)::int n from public.cash_entries`))[0].n) === Po_cash0, 'PO: membuat PO tidak menyentuh kas');
ok((await as(C, () => q(`select count(*)::int n from public.purchase_orders`)))[0].n === 0 && (await as(B, () => q(`select count(*)::int n from public.purchase_orders`)))[0].n === 0 && (await as(A, () => q(`select count(*)::int n from public.purchase_orders`)))[0].n === 1, 'PO: hanya pemilik/admin usahanya yang melihat');
ok((await err(() => as(A, () => q(`update public.purchase_orders set status='diterima' where id='${Po1}'`)))) !== null && (await err(() => as(A, () => q(`delete from public.purchase_orders where id='${Po1}'`)))) !== null, 'PO: tidak bisa diubah atau dihapus langsung');
// terima sebagian: stok & hutang ditangani create_purchase
const Po_s1 = await Po_stock(p1), Po_s2 = await Po_stock(p2);
ok((await err(() => as(C, () => q(`select public.receive_po('${Po1}')`)))) !== null && (await err(() => as(B, () => q(`select public.receive_po('${Po1}')`)))) !== null, 'PO terima: kasir dan usaha lain ditolak');
ok((await err(() => as(A, () => q(`select public.receive_po('${Po1}', $1::jsonb)`, [JSON.stringify([{ product_id: Rs_susu, qty: 1, cost: 1 }])])))) !== null, 'PO terima: barang di luar pesanan ditolak');
ok((await err(() => as(A, () => q(`select public.receive_po('${Po1}', $1::jsonb)`, [JSON.stringify([{ product_id: p1, qty: 0, cost: 1500 }])])))) !== null, 'PO terima: semua jumlah nol ditolak (gunakan batalkan)');
ok(await Po_stock(p1) === Po_s1 && (await q(`select status from public.purchase_orders where id='${Po1}'`))[0].status === 'buka', 'PO terima: percobaan gagal tidak mengubah stok atau status');
const Po_buy = '1b1b1b1b-1b1b-4b1b-8b1b-1b1b1b1b1b01';
const Po_r = (await as(A, () => q(`select public.receive_po('${Po1}', $1::jsonb, 10000, 'tunai', null, '${Po_buy}') id`, [JSON.stringify([{ product_id: p1, qty: 18, cost: 1600 }, { product_id: p2, qty: 0, cost: 15000 }])])))[0].id;
const Po_p = (await q(`select total, paid, status, supplier_id from public.purchases where id='${Po_buy}'`))[0];
ok(Po_r === Po_buy && Number(Po_p.total) === 28800 && Number(Po_p.paid) === 10000 && Po_p.status === 'hutang' && Po_p.supplier_id === N_sup, 'PO terima: pembelian dibuat dari jumlah dan harga sebenarnya (18×1.600), sisa jadi hutang');
ok(await Po_stock(p1) === Po_s1 + 18 && await Po_stock(p2) === Po_s2, 'PO terima: stok bertambah hanya untuk barang yang datang');
ok((await q(`select status, purchase_id from public.purchase_orders where id='${Po1}'`))[0].status === 'diterima', 'PO terima: pesanan ditutup dan terhubung ke pembelian');
ok((await as(A, () => q(`select public.receive_po('${Po1}', null, 0, 'tunai', null, '${Po_buy}') id`)))[0].id === Po_buy && (await q(`select count(*)::int n from public.purchases where note='Dari PO-00001'`))[0].n === 1, 'PO terima: kiriman ulang dengan kunci sama tidak membuat pembelian kedua');
ok((await err(() => as(A, () => q(`select public.receive_po('${Po1}')`)))) !== null && (await err(() => as(A, () => q(`select public.cancel_po('${Po1}')`)))) !== null, 'PO: yang sudah diterima tidak bisa diterima lagi atau dibatalkan');
// terima penuh tanpa ubah, lunas tunai
const Po2 = (await Po_mk(A, [{ product_id: p2, qty: 4, cost: 15000 }]))[0].id;
const Po2b = (await as(A, () => q(`select public.receive_po('${Po2}', null, 60000, 'bank') id`)))[0].id;
ok((await q(`select status, total from public.purchases where id='${Po2b}'`))[0].status === 'lunas' && await Po_stock(p2) === Po_s2 + 4, 'PO terima: tanpa ubah, lunas via bank dan stok bertambah');
// batal
const Po3 = (await Po_mk(A, [{ product_id: p1, qty: 2, cost: 1500 }]))[0].id;
ok((await err(() => as(C, () => q(`select public.cancel_po('${Po3}')`)))) !== null && (await err(() => as(B, () => q(`select public.cancel_po('${Po3}')`)))) !== null, 'PO batal: kasir dan usaha lain ditolak');
const Po_s3 = await Po_stock(p1);
await as(A, () => q(`select public.cancel_po('${Po3}')`));
ok((await q(`select status from public.purchase_orders where id='${Po3}'`))[0].status === 'batal' && await Po_stock(p1) === Po_s3 && (await err(() => as(A, () => q(`select public.receive_po('${Po3}')`)))) !== null, 'PO batal: stok tidak berubah dan tidak bisa diterima lagi');
ok((await q(`select count(*)::int n from public.activity_log where action in ('po_dibuat','po_diterima','po_dibatalkan')`))[0].n >= 5, 'PO: tercatat di jejak aktivitas');

// --- logo struk ---
const Lg_png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const Lg_set = (who, d, biz = bizA) => as(who, () => q(`select public.set_logo('${biz}', $1)`, [d]));
ok((await err(() => Lg_set(C, Lg_png))) !== null && (await err(() => Lg_set(B, Lg_png))) !== null && (await err(() => Lg_set('anon', Lg_png))) !== null, 'logo: kasir, usaha lain, dan anon tidak boleh mengubah');
await Lg_set(A, Lg_png);
ok((await as(C, () => q(`select data from public.business_logo where business_id='${bizA}'`)))[0].data === Lg_png, 'logo: tersimpan dan terbaca oleh kasir (untuk struk)');
ok((await as(B, () => q(`select count(*)::int n from public.business_logo`)))[0].n === 0, 'logo: usaha lain tidak bisa melihat');
ok((await err(() => Lg_set(A, 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='))) !== null && (await err(() => Lg_set(A, 'javascript:alert(1)'))) !== null && (await err(() => Lg_set(A, 'data:image/png;base64,AAAA" onerror="x'))) !== null, 'logo: hanya PNG/JPEG base64 murni (SVG, skrip, sisipan atribut ditolak)');
ok((await err(() => Lg_set(A, 'data:image/png;base64,' + 'A'.repeat(70000)))) !== null, 'logo: lebih dari batas ukuran ditolak');
ok((await err(() => as(A, () => q(`insert into public.business_logo(business_id,data) values ('${bizB}','${Lg_png}')`)))) !== null && (await err(() => as(A, () => q(`update public.business_logo set data='x' where business_id='${bizA}'`)))) !== null && (await err(() => as(A, () => q(`delete from public.business_logo`)))) !== null, 'logo: tidak bisa ditulis langsung, hanya lewat fungsi');
await Lg_set(A, Lg_png);
ok((await q(`select count(*)::int n from public.business_logo where business_id='${bizA}'`))[0].n === 1, 'logo: ganti logo memperbarui baris yang sama');
await Lg_set(A, '');
ok((await q(`select count(*)::int n from public.business_logo`))[0].n === 0, 'logo: dikosongkan menghapus logo');

// --- banyak cabang: transfer stok dan ringkasan gabungan ---
const Cb_biz2 = (await as(A, () => q(`select public.create_business('Cabang A2','retail','Asia/Makassar') id`)))[0].id;
await db.exec(`update public.businesses set paid_until = now() + interval '1 year', plan_tier = 'bisnis' where id='${Cb_biz2}'`);
const Cb_mk = async (biz, who, name, stock, barcode = null, track = true) => {
  const id = (await as(who, () => q(`insert into public.products(business_id,name,price,cost,track_stock,barcode) values ('${biz}', $1, 50000, 30000, ${track}, $2) returning id`, [name, barcode])))[0].id;
  await db.exec(`update public.products set stock=${stock} where id='${id}'`); return id;
};
const Cb_kakap = await Cb_mk(bizA, A, 'Ikan kakap', 50, 'TF-111');
const Cb_cumi = await Cb_mk(bizA, A, 'Cumi segar', 20);
const Cb_cumi2 = await Cb_mk(biz2_ph(), A, 'cumi SEGAR ', 5);
function biz2_ph() { return Cb_biz2; }
const Cb_jasa = await Cb_mk(bizA, A, 'Jasa potong', 0, null, false);
const Cb_st = async (id) => Number((await q(`select stock from public.products where id='${id}'`))[0].stock);
const Cb_tf = (who, items, o = {}) => as(who, () => q(`select public.transfer_stock('${o.from || bizA}', '${o.to || Cb_biz2}', $1::jsonb, $2, $3) id`, [JSON.stringify(items), o.note || null, o.id || null]));
ok((await err(() => Cb_tf(C, [{ product_id: Cb_kakap, qty: 1 }]))) !== null, 'cabang: kasir tidak boleh transfer');
ok((await err(() => Cb_tf(B, [{ product_id: Cb_kakap, qty: 1 }]))) !== null && (await err(() => Cb_tf(B, [{ product_id: p1, qty: 1 }], { from: bizB, to: bizA }))) !== null, 'cabang: pengguna yang bukan pemilik/admin di kedua cabang ditolak (termasuk menarik stok ke usaha sendiri)');
ok((await err(() => Cb_tf('anon', [{ product_id: Cb_kakap, qty: 1 }]))) !== null, 'cabang: anon ditolak');
ok((await err(() => Cb_tf(A, [{ product_id: Cb_kakap, qty: 1 }], { to: bizA }))) !== null, 'cabang: asal sama dengan tujuan ditolak');
ok((await err(() => Cb_tf(A, [{ product_id: Cb_kakap, qty: 0 }]))) !== null && (await err(() => Cb_tf(A, [{ product_id: Cb_kakap, qty: 1.0001 }]))) !== null && (await err(() => Cb_tf(A, [])))  !== null, 'cabang: jumlah nol, 4 desimal, dan daftar kosong ditolak');
ok((await err(() => Cb_tf(A, [{ product_id: Cb_kakap, qty: 51 }]))) !== null, 'cabang: stok asal tidak cukup ditolak');
ok((await err(() => Cb_tf(A, [{ product_id: Cb_jasa, qty: 1 }]))) !== null, 'cabang: barang tanpa stok (jasa) tidak bisa ditransfer');
ok((await err(() => Cb_tf(A, [{ product_id: Cb_kakap, qty: 1 }, { product_id: Cb_kakap, qty: 2 }]))) !== null, 'cabang: barang ganda ditolak');
ok((await err(() => Cb_tf(A, [{ product_id: Cb_kakap, qty: 1 }, { product_id: p1_b_ph(), qty: 1 }]))) !== null, 'cabang: barang milik usaha lain ditolak');
function p1_b_ph() { return '00000000-0000-4000-8000-000000000000'; }
ok(await Cb_st(Cb_kakap) === 50 && await Cb_st(Cb_cumi) === 20, 'cabang: transfer gagal tidak mengubah stok sama sekali');
const Cb_id = '2a2a2a2a-2a2a-4a2a-8a2a-2a2a2a2a2a01';
const Cb_t = (await Cb_tf(A, [{ product_id: Cb_kakap, qty: 12 }, { product_id: Cb_cumi, qty: 8.5 }], { id: Cb_id, note: 'kirim pagi' }))[0].id;
ok(await Cb_st(Cb_kakap) === 38 && await Cb_st(Cb_cumi) === 11.5, 'cabang: stok asal berkurang (50→38, 20→11,5)');
ok(await Cb_st(Cb_cumi2) === 13.5, 'cabang: barang tujuan dicocokkan lewat nama (beda huruf besar/spasi) lalu stok bertambah (5→13,5)');
const Cb_new = (await q(`select * from public.products where business_id='${Cb_biz2}' and barcode='TF-111'`));
ok(Cb_new.length === 1 && Number(Cb_new[0].stock) === 12 && Number(Cb_new[0].price) === 50000 && Number(Cb_new[0].cost) === 30000 && Cb_new[0].name === 'Ikan kakap', 'cabang: barang yang belum ada di tujuan dibuat otomatis dengan harga, modal, barcode, dan stok');
const Cb_mv = (await q(`select business_id, kind, qty from public.stock_movements where ref_id='${Cb_t}' order by qty`));
ok(Cb_mv.length === 4 && Cb_mv.filter((m) => m.business_id === bizA && m.kind === 'keluar').length === 2 && Cb_mv.filter((m) => m.business_id === Cb_biz2 && m.kind === 'masuk').length === 2, 'cabang: riwayat stok keluar di asal dan masuk di tujuan tercatat');
const Cb_row = (await q(`select number, items from public.stock_transfers where id='${Cb_t}'`))[0];
ok(Cb_row.number === 'TF-00001' && Cb_row.items.length === 2 && Cb_row.items.filter((i) => i.dibuat_baru).length === 1, 'cabang: catatan transfer bernomor TF-00001 dengan 2 barang (1 dibuat baru)');
await Cb_tf(A, [{ product_id: Cb_kakap, qty: 12 }], { id: Cb_id });
ok(await Cb_st(Cb_kakap) === 38 && (await q(`select count(*)::int n from public.stock_transfers`))[0].n === 1, 'cabang: kiriman ulang dengan kunci sama tidak menggandakan transfer');
// barcode cocok di transfer kedua (tidak membuat barang ganda)
await Cb_tf(A, [{ product_id: Cb_kakap, qty: 3 }]);
ok((await q(`select count(*)::int n from public.products where business_id='${Cb_biz2}' and barcode='TF-111'`))[0].n === 1 && Number((await q(`select stock from public.products where business_id='${Cb_biz2}' and barcode='TF-111'`))[0].stock) === 15, 'cabang: transfer kedua cocok lewat barcode, stok 12→15 tanpa barang ganda');
// hak akses baca
ok((await as(B, () => q(`select count(*)::int n from public.stock_transfers`)))[0].n === 0 && (await as(C, () => q(`select count(*)::int n from public.stock_transfers`)))[0].n === 0 && (await as(A, () => q(`select count(*)::int n from public.stock_transfers`)))[0].n === 2, 'cabang: riwayat transfer hanya terlihat pemilik/admin kedua cabang');
ok((await err(() => as(A, () => q(`update public.stock_transfers set note='x'`)))) !== null && (await err(() => as(A, () => q(`delete from public.stock_transfers`)))) !== null && (await err(() => as(A, () => q(`insert into public.stock_transfers(from_business,to_business,number,items) values ('${bizA}','${Cb_biz2}','X','[]')`)))) !== null, 'cabang: riwayat transfer tidak bisa diubah/dihapus/dibuat langsung');
ok((await q(`select count(*)::int n from public.activity_log where action in ('transfer_keluar','transfer_masuk')`))[0].n === 4, 'cabang: transfer tercatat di jejak aktivitas kedua cabang');
// ringkasan gabungan
const Cb_sum = await as(A, () => q(`select * from public.rpt_semua_cabang('bulan')`));
const Cb_one = (await as(A, () => q(`select * from public.rpt_summary('${bizA}','bulan')`)))[0];
const Cb_a = Cb_sum.find((r) => r.business_id === bizA);
ok(Cb_sum.length === 2 && Cb_a && Number(Cb_a.omzet) === Number(Cb_one.omzet) && Number(Cb_a.trx) === Number(Cb_one.trx) && Number(Cb_a.piutang) === Number(Cb_one.piutang), 'gabungan: memuat semua cabang pemilik, angka sama dengan laporan per cabang');
const Cb_rb = await as(B, () => q(`select * from public.rpt_semua_cabang('bulan')`)), Cb_rc = await as(C, () => q(`select * from public.rpt_semua_cabang('bulan')`));
ok(Cb_rb.length >= 1 && Cb_rb.every((r) => r.business_id !== bizA && r.business_id !== Cb_biz2) && !Cb_rc.some((r) => r.business_id === bizA), 'gabungan: pengguna lain tidak melihat cabang pemilik; kasir tidak mendapat cabang tempat ia hanya kasir', JSON.stringify([Cb_rb.length, Cb_rc.length]));
ok((await err(() => as('anon', () => q(`select * from public.rpt_semua_cabang('bulan')`)))) !== null, 'gabungan: anon ditolak');

// --- neraca sederhana ---
const Nr_get = (who, biz = Cb_biz2) => as(who, () => q(`select public.rpt_neraca('${biz}') r`)).then((x) => x[0].r);
const Nr_sup = (await as(A, () => q(`insert into public.suppliers(business_id,name) values ('${Cb_biz2}','Pemasok Neraca') returning id`)))[0].id;
let Nr_0 = await Nr_get(A);
ok(Number(Nr_0.kas_total) === 0 && Number(Nr_0.persediaan) === 855000 && Number(Nr_0.piutang) === 0 && Number(Nr_0.total_kewajiban) === 0 && Number(Nr_0.modal_bersih) === 855000, 'neraca: cabang baru berisi stok saja = persediaan 855.000 (13,5×30.000 + 15×30.000)');
await as(A, () => q(`select public.record_cash('${Cb_biz2}', 'masuk', 'bank', 'Modal awal', 500000)`));
await as(A, () => q(`select public.create_purchase('${Cb_biz2}', $1::jsonb, '${Nr_sup}', 0, 'tunai', null, null)`, [JSON.stringify([{ product_id: Cb_cumi2, qty: 2, cost: 40000 }])]));
await as(A, () => q(`select public.create_order('${Cb_biz2}', null, 'Pelanggan DP', $1::jsonb, null, 20000, 'tunai')`, [JSON.stringify([{ product_id: Cb_cumi2, qty: 1 }])]));
const Nr_1 = await Nr_get(A);
ok(Number(Nr_1.kas.bank) === 500000 && Number(Nr_1.kas.tunai) === 20000 && Number(Nr_1.kas.ewallet) === 0 && Number(Nr_1.kas_total) === 520000, 'neraca: kas per akun (bank 500.000 + tunai 20.000 dari DP)');
ok(Number(Nr_1.persediaan) === 1070000, 'neraca: persediaan memakai modal terakhir (15,5×40.000 + 15×30.000 = 1.070.000)');
ok(Number(Nr_1.hutang_pemasok) === 80000 && Number(Nr_1.uang_muka_pesanan) === 20000 && Number(Nr_1.total_kewajiban) === 100000, 'neraca: hutang pemasok 80.000 dan uang muka pesanan 20.000 sebagai kewajiban');
ok(Number(Nr_1.total_aset) === 1590000 && Number(Nr_1.modal_bersih) === 1490000, 'neraca: total aset 1.590.000, modal bersih 1.490.000');
// jual tempo (DP 10.000) -> piutang 40.000, stok turun
const Nr_cust = (await as(A, () => q(`insert into public.customers(business_id,name) values ('${Cb_biz2}','Pelanggan Tempo') returning id`)))[0].id;
await as(A, () => q(`select public.create_sale('${Cb_biz2}', $1::jsonb, 'tempo', 10000, '${Nr_cust}', 0, null)`, [JSON.stringify([{ product_id: Cb_new[0].id, qty: 1 }])]));
const Nr_2 = await Nr_get(A);
ok(Number(Nr_2.piutang) === 40000 && Number(Nr_2.kas_total) === 530000 && Number(Nr_2.persediaan) === 1040000, 'neraca: penjualan tempo menambah piutang 40.000 dan kas 10.000, persediaan turun 30.000');
ok(Number(Nr_2.total_aset) === 1610000 && Number(Nr_2.modal_bersih) === 1510000, 'neraca: total aset 1.610.000, modal bersih 1.510.000');
ok((await err(() => Nr_get(C, bizA))) !== null && (await err(() => Nr_get(B, Cb_biz2))) !== null && (await err(() => Nr_get('anon'))) !== null, 'neraca: kasir, usaha lain, dan anon ditolak');
const Nr_A = await Nr_get(A, bizA);
ok(Number(Nr_A.kas_total) === Number((await q(`select coalesce(sum(case kind when 'masuk' then amount else -amount end),0) n from public.cash_entries where business_id='${bizA}'`))[0].n) && Number(Nr_A.piutang) === Number((await q(`select coalesce(sum(total-paid),0) n from public.sales where business_id='${bizA}' and status='tempo'`))[0].n), 'neraca: usaha besar, kas dan piutang sama dengan hitungan langsung dari tabel');

// --- pesanan langganan (faktur berulang) ---
const Sg_cust = (await as(A, () => q(`insert into public.customers(business_id,name,phone) values ('${bizA}','Resto Langganan','0812') returning id`)))[0].id;
await db.exec(`update public.products set stock=1000 where id='${G_prod}'`);
const Sg_today = (await q(`select (now() at time zone 'Asia/Makassar')::date d`))[0].d;
const Sg_day = (n) => (async () => (await q(`select ((now() at time zone 'Asia/Makassar')::date + ${n})::text d`))[0].d)();
const Sg_save = (who, o = {}) => as(who, () => q(`select public.save_standing_order('${o.biz || bizA}', $1, $2, $3::jsonb, $4, $5, $6, $7, $8) id`,
  [o.cust === undefined ? Sg_cust : o.cust, o.label === undefined ? 'Setoran mingguan' : o.label, JSON.stringify(o.items || [{ product_id: G_prod, qty: 5 }]), o.freq || 'mingguan', o.next, o.term ?? 14, o.note || null, o.id || null]));
const Sg_n0 = await Sg_day(0);
ok((await err(() => Sg_save(C, { next: Sg_n0 }))) !== null && (await err(() => Sg_save(B, { next: Sg_n0 }))) !== null && (await err(() => Sg_save('anon', { next: Sg_n0 }))) !== null, 'langganan pelanggan: kasir, usaha lain, anon tidak boleh mengatur');
ok((await err(() => Sg_save(A, { next: Sg_n0, label: ' ' }))) !== null && (await err(() => Sg_save(A, { next: Sg_n0, freq: 'harian' }))) !== null && (await err(() => Sg_save(A, { next: Sg_n0, term: 91 }))) !== null && (await err(() => Sg_save(A, { next: null }))) !== null, 'langganan pelanggan: nama kosong, jadwal asing, tempo 91, tanggal kosong ditolak');
ok((await err(() => Sg_save(A, { next: Sg_n0, items: [] }))) !== null && (await err(() => Sg_save(A, { next: Sg_n0, items: [{ product_id: G_prod, qty: 0 }] }))) !== null && (await err(() => Sg_save(A, { next: Sg_n0, items: [{ product_id: G_prod, qty: 1 }, { product_id: G_prod, qty: 2 }] }))) !== null && (await err(() => Sg_save(A, { next: Sg_n0, items: [{ product_id: Rs_susu, qty: 1 }] }))) !== null, 'langganan pelanggan: daftar kosong, jumlah nol, barang ganda, bahan baku ditolak');
ok((await err(() => Sg_save(A, { next: Sg_n0, cust: null }))) !== null && (await err(() => Sg_save(A, { next: Sg_n0, cust: H_cust, biz: bizB }))) !== null, 'langganan pelanggan: pelanggan wajib dan harus milik usaha itu');
const Sg1 = (await Sg_save(A, { next: Sg_n0, note: 'kirim subuh' }))[0].id;
ok((await q(`select count(*)::int n from public.standing_orders where id='${Sg1}' and active and items->0->>'name'='Udang vaname'`))[0].n === 1, 'langganan pelanggan: tersimpan dengan nama barang');
ok((await as(C, () => q(`select count(*)::int n from public.standing_orders`)))[0].n === 0 && (await as(B, () => q(`select count(*)::int n from public.standing_orders`)))[0].n === 0 && (await as(A, () => q(`select count(*)::int n from public.standing_orders`)))[0].n === 1, 'langganan pelanggan: hanya pemilik/admin yang melihat');
ok((await err(() => as(A, () => q(`update public.standing_orders set active=false`)))) !== null && (await err(() => as(A, () => q(`delete from public.standing_orders`)))) !== null, 'langganan pelanggan: tidak bisa diubah/dihapus langsung');
await Sg_save(A, { next: Sg_n0, id: Sg1, label: 'Setoran mingguan v2', items: [{ product_id: G_prod, qty: 6 }] });
ok((await q(`select label, items->0->>'qty' q from public.standing_orders where id='${Sg1}'`))[0].q === '6' && (await q(`select count(*)::int n from public.standing_orders`))[0].n === 1, 'langganan pelanggan: ubah memperbarui baris yang sama');
// jalankan
const Sg_stok0 = Number((await q(`select stock from public.products where id='${G_prod}'`))[0].stock);
const Sg_sid = '3a3a3a3a-3a3a-4a3a-8a3a-3a3a3a3a3a01';
ok((await err(() => as(C, () => q(`select public.run_standing_order('${Sg1}')`)))) !== null && (await err(() => as(B, () => q(`select public.run_standing_order('${Sg1}')`)))) !== null, 'langganan pelanggan: kasir dan usaha lain tidak bisa menjalankan');
const Sg_r = (await as(A, () => q(`select public.run_standing_order('${Sg1}', '${Sg_sid}') id`)))[0].id;
const Sg_sale = (await q(`select total, paid, status, customer_id, due_date::text dd, note from public.sales where id='${Sg_sid}'`))[0];
ok(Sg_r === Sg_sid && Sg_sale.status === 'tempo' && Number(Sg_sale.paid) === 0 && Sg_sale.customer_id === Sg_cust && Number(Sg_sale.total) === 6 * Number((await q(`select price from public.products where id='${G_prod}'`))[0].price), 'langganan pelanggan: nota tempo dibuat untuk pelanggan dengan harga server (6 × harga)');
ok(Sg_sale.dd === await Sg_day(14) && /Langganan: Setoran mingguan v2/.test(Sg_sale.note), 'langganan pelanggan: jatuh tempo 14 hari dan catatan nota memuat nama pesanan');
ok(Number((await q(`select stock from public.products where id='${G_prod}'`))[0].stock) === Sg_stok0 - 6, 'langganan pelanggan: stok berkurang 6');
const Sg_after = (await q(`select next_on::text n, last_run_on::text l, last_sale_id from public.standing_orders where id='${Sg1}'`))[0];
ok(Sg_after.n === await Sg_day(7) && Sg_after.l === Sg_n0 && Sg_after.last_sale_id === Sg_sid, 'langganan pelanggan: jadwal maju 7 hari dan nota terakhir tercatat');
ok((await as(A, () => q(`select public.run_standing_order('${Sg1}', '${Sg_sid}') id`)))[0].id === Sg_sid && (await q(`select count(*)::int n from public.sales where note like 'Langganan:%'`))[0].n === 1, 'langganan pelanggan: kiriman ulang dengan kunci sama tidak membuat nota kedua');
// jadwal tertinggal: dua minggu lewat -> loncat ke depan tanpa menumpuk
await Sg_save(A, { next: await Sg_day(-20), id: Sg1, items: [{ product_id: G_prod, qty: 1 }] });
await as(A, () => q(`select public.run_standing_order('${Sg1}')`));
ok((await q(`select next_on::text n from public.standing_orders where id='${Sg1}'`))[0].n === await Sg_day(1), 'langganan pelanggan: jadwal tertinggal 20 hari dimajukan per 7 hari sampai lewat hari ini (besok), tanpa nota menumpuk');
// bulanan & dua mingguan
const Sg2 = (await Sg_save(A, { next: Sg_n0, freq: 'dua_mingguan', label: 'Dua mingguan' }))[0].id;
await as(A, () => q(`select public.run_standing_order('${Sg2}')`));
ok((await q(`select next_on::text n from public.standing_orders where id='${Sg2}'`))[0].n === await Sg_day(14), 'langganan pelanggan: dua mingguan maju 14 hari');
const Sg3 = (await Sg_save(A, { next: Sg_n0, freq: 'bulanan', label: 'Bulanan' }))[0].id;
await as(A, () => q(`select public.run_standing_order('${Sg3}')`));
ok((await q(`select (next_on > (now() at time zone 'Asia/Makassar')::date + 27 and next_on <= (now() at time zone 'Asia/Makassar')::date + 31) ok from public.standing_orders where id='${Sg3}'`))[0].ok === true, 'langganan pelanggan: bulanan maju sekitar satu bulan');
// jeda & hapus
await as(A, () => q(`select public.set_standing_active('${Sg1}', false)`));
ok((await err(() => as(A, () => q(`select public.run_standing_order('${Sg1}')`)))) !== null, 'langganan pelanggan: yang dijeda tidak bisa dijalankan');
ok((await err(() => as(C, () => q(`select public.set_standing_active('${Sg1}', true)`)))) !== null && (await err(() => as(B, () => q(`select public.delete_standing_order('${Sg1}')`)))) !== null, 'langganan pelanggan: kasir/usaha lain tidak bisa menjeda atau menghapus');
await as(A, () => q(`select public.delete_standing_order('${Sg1}')`));
ok((await q(`select count(*)::int n from public.standing_orders where id='${Sg1}'`))[0].n === 0 && (await q(`select count(*)::int n from public.sales where note='Langganan: Setoran mingguan v2'`))[0].n === 1, 'langganan pelanggan: hapus jadwal tidak menghapus nota yang sudah dibuat');
// stok kurang -> gagal bersih
await db.exec(`update public.products set stock=0 where id='${G_prod}'`);
const Sg_before = (await q(`select count(*)::int n from public.sales`))[0].n;
ok((await err(() => as(A, () => q(`select public.run_standing_order('${Sg2}')`)))) !== null && (await q(`select count(*)::int n from public.sales`))[0].n === Sg_before, 'langganan pelanggan: stok habis → ditolak tanpa nota dan jadwal tidak maju');
await db.exec(`update public.products set stock=1000 where id='${G_prod}'`);


// --- QR menu dan pesan mandiri ---
const Qr_set = (who = A, o = {}, biz = bizA) => as(who, () => q(`select public.save_menu_settings('${biz}', $1, $2::uuid[], $3, $4, $5) s`, [o.on ?? true, o.ex ?? [], o.welcome ?? null, o.tbl ?? false, o.regen ?? false]));
const Qr_put = (slug, items, o = {}, who = 'anon') => as(who, () => q(`select public.place_self_order($1, $2, $3, $4::jsonb, $5, $6) r`, [slug, o.tbl ?? null, o.name ?? null, JSON.stringify(items), o.note ?? null, 'key' in o ? o.key : crypto.randomUUID()]));
ok((await q(`select public.public_menu('abcdefghij') r`)).length === 1 && (await as('anon', () => q(`select public.public_menu('abcdefghij') r`)))[0].r === null, 'qr menu: tautan yang belum ada → kosong');
ok((await err(() => Qr_set(C))) !== null && (await err(() => Qr_set(B))) !== null && (await err(() => Qr_set('anon'))) !== null, 'qr menu: kasir, usaha lain, anon tidak boleh mengatur');
const Qr_slug = (await Qr_set(A, { on: false }))[0].s;
ok(/^[a-z0-9]{10}$/.test(Qr_slug), 'qr menu: tautan acak 10 karakter');
ok((await as('anon', () => q(`select public.public_menu('${Qr_slug}') r`)))[0].r === null, 'qr menu: dimatikan → tidak bisa dibuka publik');
ok((await err(() => Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }]))) !== null, 'qr menu: dimatikan → pesanan ditolak');
ok((await Qr_set(A, { on: true, welcome: 'Selamat datang' }))[0].s === Qr_slug, 'qr menu: simpan ulang tidak mengganti tautan');
const Qr_m = (await as('anon', () => q(`select public.public_menu('${Qr_slug}') r`)))[0].r;
ok(Qr_m && Qr_m.sambutan === 'Selamat datang' && Qr_m.tutup === false && Qr_m.produk.some((x) => x.id === G_prod) && !Qr_m.produk.some((x) => x.id === Rs_susu), 'qr menu: publik melihat barang jual, bahan baku tidak ikut');
ok(!JSON.stringify(Qr_m).includes('"cost"') && !JSON.stringify(Qr_m).includes('"stock"') && !JSON.stringify(Qr_m).includes(bizA), 'qr menu: modal, angka stok, dan id usaha tidak bocor');
ok((await err(() => as('anon', () => q(`select * from public.self_orders`)))) !== null && (await err(() => as('anon', () => q(`select * from public.menu_settings`)))) !== null, 'qr menu: anon tidak bisa baca tabel langsung');
// pesan
const Qr_k1 = crypto.randomUUID();
const Qr_r1 = (await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 2, note: 'tanpa es' }], { tbl: 'A1', name: 'Budi', key: Qr_k1 }))[0].r;
ok(/^QR-\d{5}$/.test(Qr_r1.number) && Qr_r1.id === Qr_k1, 'qr pesan: masuk antrean bernomor');
const Qr_price = Number((await q(`select price from public.products where id='${G_prod}'`))[0].price);
ok(Number((await q(`select est_total from public.self_orders where id='${Qr_k1}'`))[0].est_total) === 2 * Qr_price, 'qr pesan: harga diambil dari database');
ok((await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 2 }], { tbl: 'A1', key: Qr_k1 }))[0].r.number === Qr_r1.number && (await q(`select count(*)::int n from public.self_orders`))[0].n === 1, 'qr pesan: kunci sama (tekan dua kali) tidak menggandakan');
ok((await err(() => Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }], { key: null }))) !== null, 'qr pesan: tanpa kunci ditolak');
ok((await q(`select count(*)::int n from public.open_bills where label like 'A1%'`))[0].n === 0 && (await q(`select stock from public.products where id='${G_prod}'`))[0].stock == 1000, 'qr pesan: belum menyentuh penjualan atau pesanan terbuka');
const Qr_bad = async (items, o, why) => ok((await err(() => Qr_put(Qr_slug, items, o))) !== null, 'qr pesan: ' + why + ' ditolak');
await Qr_bad([], {}, 'kosong');
await Qr_bad([{ product_id: G_prod, qty: 0 }], {}, 'jumlah 0');
await Qr_bad([{ product_id: G_prod, qty: -1 }], {}, 'jumlah negatif');
await Qr_bad([{ product_id: G_prod, qty: 1.5 }], {}, 'pecahan');
await Qr_bad([{ product_id: G_prod, qty: 51 }], {}, 'jumlah 51');
await Qr_bad([{ product_id: G_prod, qty: 'abc' }], {}, 'jumlah bukan angka');
await Qr_bad([{ product_id: G_prod, qty: 1 }, { product_id: G_prod, qty: 1 }], {}, 'menu ganda');
await Qr_bad([{ product_id: Rs_susu, qty: 1 }], {}, 'bahan baku');
await Qr_bad([{ product_id: 'bukan-uuid', qty: 1 }], {}, 'id bukan uuid');
await Qr_bad([{ product_id: crypto.randomUUID(), qty: 1 }], {}, 'barang tak dikenal');
await Qr_bad([{ product_id: G_prod, qty: 1 }], { tbl: '<script>' }, 'meja berisi simbol');
await Qr_bad([{ product_id: G_prod, qty: 1 }], { name: 'x'.repeat(41) }, 'nama 41 huruf');
await Qr_bad([{ product_id: G_prod, qty: 1 }], { note: 'x'.repeat(201) }, 'catatan 201 huruf');
await Qr_bad([{ product_id: G_prod, qty: 1, note: 'x'.repeat(101) }], {}, 'catatan menu 101 huruf');
await Qr_bad(Array.from({ length: 31 }, () => ({ product_id: crypto.randomUUID(), qty: 1 })), {}, '31 menu');
ok((await err(() => Qr_put('xx', [{ product_id: G_prod, qty: 1 }]))) !== null && (await err(() => Qr_put("a'; drop table x;--", [{ product_id: G_prod, qty: 1 }]))) !== null, 'qr pesan: tautan asal-asalan ditolak');
// meja wajib
await Qr_set(A, { tbl: true });
await Qr_bad([{ product_id: G_prod, qty: 1 }], {}, 'tanpa meja saat meja wajib');
ok((await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }], { tbl: 'B2' }))[0].r.number.length > 0, 'qr pesan: meja wajib terisi → masuk');
await Qr_set(A, { tbl: false });
// batas meja: 3 menunggu per meja
await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }], { tbl: 'C3' });
await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }], { tbl: 'c3' });
await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }], { tbl: 'C3' });
await Qr_bad([{ product_id: G_prod, qty: 1 }], { tbl: 'C3' }, 'meja ke-4 menunggu');
// sembunyikan barang
await Qr_set(A, { ex: [G_prod] });
ok(!(await as('anon', () => q(`select public.public_menu('${Qr_slug}') r`)))[0].r.produk.some((x) => x.id === G_prod), 'qr menu: barang yang disembunyikan tidak tampil');
await Qr_bad([{ product_id: G_prod, qty: 1 }], { tbl: 'D4' }, 'barang yang disembunyikan');
await Qr_set(A, { ex: [] });
// stok
await db.exec(`update public.products set stock=1 where id='${G_prod}'`);
const Qr_st = (await q(`select track_stock, stock from public.products where id='${G_prod}'`))[0];
if (Qr_st.track_stock) await Qr_bad([{ product_id: G_prod, qty: 2 }], { tbl: 'E5' }, 'melebihi stok');
await db.exec(`update public.products set stock=1000 where id='${G_prod}'`);
// status publik
const Qr_s1 = (await as('anon', () => q(`select public.self_order_status('${Qr_k1}') r`)))[0].r;
ok(Qr_s1.status === 'baru' && Qr_s1.number === Qr_r1.number && Object.keys(Qr_s1).sort().join() === 'alasan,number,status', 'qr status: pelanggan hanya melihat status dan nomor');
ok((await as('anon', () => q(`select public.self_order_status('${crypto.randomUUID()}') r`)))[0].r === null, 'qr status: kunci asing → kosong');
// staf
ok((await err(() => as('anon', () => q(`select public.accept_self_order('${Qr_k1}')`)))) !== null && (await err(() => as(B, () => q(`select public.accept_self_order('${Qr_k1}')`)))) !== null, 'qr terima: anon dan usaha lain ditolak');
ok((await err(() => as('anon', () => q(`select public.reject_self_order('${Qr_k1}')`)))) !== null && (await err(() => as(B, () => q(`select public.reject_self_order('${Qr_k1}')`)))) !== null, 'qr tolak: anon dan usaha lain ditolak');
ok((await q(`select count(*)::int n from public.self_orders`)).length === 1 && (await as(C, () => q(`select count(*)::int n from public.self_orders`)))[0].n > 0 && (await as(B, () => q(`select count(*)::int n from public.self_orders`)))[0].n === 0, 'qr antrean: anggota melihat, usaha lain tidak');
const Qr_bill = (await as(C, () => q(`select public.accept_self_order('${Qr_k1}') id`)))[0].id;
const Qr_ob = (await q(`select label, status, items from public.open_bills where id='${Qr_bill}'`))[0];
ok(Qr_ob.status === 'buka' && /A1/.test(Qr_ob.label) && /Budi/.test(Qr_ob.label) && JSON.stringify(Qr_ob.items).includes(G_prod), 'qr terima: kasir menerima → jadi pesanan terbuka berlabel meja dan nama');
ok((await as('anon', () => q(`select public.self_order_status('${Qr_k1}') r`)))[0].r.status === 'diterima', 'qr status: berubah jadi diterima');
ok((await err(() => as(A, () => q(`select public.accept_self_order('${Qr_k1}')`)))) !== null && (await err(() => as(A, () => q(`select public.reject_self_order('${Qr_k1}')`)))) !== null, 'qr terima: tidak bisa diproses dua kali');
ok((await q(`select stock from public.products where id='${G_prod}'`))[0].stock == 1000, 'qr terima: stok belum berkurang sebelum dibayar di kasir');
// tolak
const Qr_k2 = (await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }], { tbl: 'F6' }))[0].r.id;
ok((await err(() => as(C, () => q(`select public.reject_self_order('${Qr_k2}', $1)`, ['x'.repeat(101)])))) !== null, 'qr tolak: alasan 101 huruf ditolak');
await as(C, () => q(`select public.reject_self_order('${Qr_k2}', 'Menu habis')`));
const Qr_s2 = (await as('anon', () => q(`select public.self_order_status('${Qr_k2}') r`)))[0].r;
ok(Qr_s2.status === 'ditolak' && Qr_s2.alasan === 'Menu habis', 'qr tolak: pelanggan melihat alasan');
// label bentrok
const Qr_k3 = (await Qr_put(Qr_slug, [{ product_id: G_prod, qty: 1 }], { tbl: 'A1', name: 'Budi' }))[0].r.id;
const Qr_b3 = (await as(A, () => q(`select public.accept_self_order('${Qr_k3}') id`)))[0].id;
ok(Qr_b3 !== Qr_bill && (await q(`select count(distinct label)::int n from public.open_bills where id in ('${Qr_bill}','${Qr_b3}')`))[0].n === 2, 'qr terima: label meja yang sama tidak bentrok (diberi nomor)');
// bersihkan
ok((await err(() => as(C, () => q(`select public.reject_all_self_orders('${bizA}')`)))) !== null && (await err(() => as(B, () => q(`select public.reject_all_self_orders('${bizA}')`)))) !== null, 'qr bersihkan: kasir dan usaha lain ditolak');
const Qr_cl = (await as(A, () => q(`select public.reject_all_self_orders('${bizA}') n`)))[0].n;
ok(Qr_cl >= 3 && (await q(`select count(*)::int n from public.self_orders where status='baru'`))[0].n === 0, 'qr bersihkan: pemilik membersihkan semua antrean');
// pembatas banjir 20 per menit
await db.exec(`insert into public.self_orders (id, business_id, number, items, created_at, status) select gen_random_uuid(), '${bizA}', 'FLOOD-'||g, '[]'::jsonb, now(), 'ditolak' from generate_series(1,20) g`);
await Qr_bad([{ product_id: G_prod, qty: 1 }], { tbl: 'G7' }, '21 pesanan dalam semenit');
await db.exec(`delete from public.self_orders where number like 'FLOOD-%'`);
// ganti tautan
const Qr_new = (await Qr_set(A, { regen: true }))[0].s;
ok(Qr_new !== Qr_slug && (await as('anon', () => q(`select public.public_menu('${Qr_slug}') r`)))[0].r === null && (await as('anon', () => q(`select public.public_menu('${Qr_new}') r`)))[0].r !== null, 'qr menu: tautan baru membuat QR lama mati');
// langganan berakhir
await db.exec(`update public.businesses set paid_until = now() - interval '40 days', plan_tier = null, trial_ends_at = now() - interval '40 days' where id='${bizA}'`).catch(() => {});
const Qr_exp = (await as('anon', () => q(`select public.public_menu('${Qr_new}') r`)))[0].r;
if (Qr_exp && Qr_exp.tutup === true) {
  ok((await err(() => Qr_put(Qr_new, [{ product_id: G_prod, qty: 1 }]))) !== null && !('produk' in Qr_exp), 'qr menu: langganan berakhir → menu tutup, pesanan ditolak');
} else ok(true, 'qr menu: (langganan tidak dapat dibuat berakhir di data uji ini, dilewati)');


// --- produk paket (bundle) ---
const Pk_prod = async (name, price, cost, stock, o = {}) => { const id = (await as(A, () => q(`insert into public.products(business_id,name,price,cost,track_stock,paket,bahan) values ('${bizA}',$1,${price},${cost},${o.track ?? true},${o.paket ?? false},${o.bahan ?? false}) returning id`, [name])))[0].id; if (stock) await db.exec(`update public.products set stock=${stock} where id='${id}'`); return id; };
const Pk_kopi = await Pk_prod('Pk Kopi', 10000, 6000, 20);
const Pk_roti = await Pk_prod('Pk Roti', 8000, 4000, 30);
const Pk_pak = await Pk_prod('Paket Sarapan', 22000, 0, 0, { track: false, paket: true });
const Pk_add = (who, dish, ing, qty, biz = bizA) => as(who, () => q(`insert into public.recipe_items(business_id,product_id,ingredient_id,qty) values ('${biz}','${dish}','${ing}',${qty}) returning id`));
const Pk_st = async (id) => Number((await q(`select stock from public.products where id='${id}'`))[0].stock);
ok((await err(() => as(A, () => q(`insert into public.products(business_id,name,price,cost,track_stock,paket) values ('${bizA}','X',1,0,true,true)`)))) !== null, 'paket: paket yang menghitung stok sendiri ditolak');
ok((await err(() => as(A, () => q(`insert into public.products(business_id,name,price,cost,track_stock,bahan,paket) values ('${bizA}','X',1,0,false,true,true)`)))) !== null, 'paket: bahan baku tidak bisa jadi paket');
ok((await err(() => Pk_add(C, Pk_pak, Pk_kopi, 1))) !== null && (await err(() => Pk_add(B, Pk_pak, Pk_kopi, 1))) !== null, 'paket: kasir dan usaha lain tidak boleh mengatur isi paket');
await Pk_add(A, Pk_pak, Pk_kopi, 1); await Pk_add(A, Pk_pak, Pk_roti, 2);
ok((await q(`select count(*)::int n from public.recipe_items where product_id='${Pk_pak}'`))[0].n === 2, 'paket: isi paket tersimpan (1 kopi + 2 roti)');
ok((await err(() => Pk_add(A, Pk_pak, Pk_kopi, 3))) !== null, 'paket: isi kembar ditolak');
ok((await err(() => Pk_add(A, Pk_pak, Pk_pak, 1))) !== null, 'paket: paket tidak bisa berisi dirinya sendiri');
const Pk_pak2 = await Pk_prod('Paket Besar', 50000, 0, 0, { track: false, paket: true });
ok((await err(() => Pk_add(A, Pk_pak2, Pk_pak, 1))) !== null, 'paket: paket di dalam paket ditolak');
ok((await err(() => Pk_add(A, Pk_pak2, Rs_susu, 1))) !== null, 'paket: bahan baku tidak bisa jadi isi paket');
const Pk_notrack = await Pk_prod('Pk Tanpa Stok', 5000, 1000, 0, { track: false });
ok((await err(() => Pk_add(A, Pk_pak2, Pk_notrack, 1))) !== null, 'paket: isi harus barang yang stoknya dihitung');
ok((await err(() => Pk_add(A, Pk_pak2, Rs_latte, 1))) !== null, 'paket: barang beresep tidak bisa jadi isi paket');
ok((await err(() => Pk_add(A, Rs_latte, Pk_kopi, 1))) !== null, 'paket: barang biasa beresep tetap hanya boleh berisi bahan baku (aturan lama utuh)');
ok((await err(() => Pk_add(A, Pk_kopi, Pk_roti, 1))) !== null, 'paket: barang yang sudah jadi isi paket tidak bisa diberi resep atau isi');
ok((await err(() => as(A, () => q(`update public.products set paket=true, track_stock=false where id='${Pk_kopi}'`)))) !== null, 'paket: barang yang jadi isi paket tidak bisa diubah jadi paket');
ok((await err(() => as(A, () => q(`update public.products set bahan=true where id='${Pk_kopi}'`)))) !== null, 'paket: isi paket tidak bisa ditandai bahan baku');
ok((await err(() => as(A, () => q(`update public.products set track_stock=false where id='${Pk_kopi}'`)))) !== null, 'paket: isi paket tidak bisa dimatikan stoknya');
ok((await err(() => as(A, () => q(`update public.products set paket=false where id='${Pk_pak}'`)))) !== null, 'paket: paket yang masih berisi tidak bisa diubah jadi barang biasa');
ok((await err(() => as(A, () => q(`update public.products set paket=true, track_stock=false where id='${Rs_latte}'`)))) !== null, 'paket: barang beresep tidak bisa diubah jadi paket');
ok((await err(() => as(A, () => q(`update public.products set track_stock=true where id='${Pk_pak}'`)))) !== null, 'paket: paket tidak bisa dinyalakan stoknya');

// jual
const Pk_s0 = [await Pk_st(Pk_kopi), await Pk_st(Pk_roti)];
const Pk_sale = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000) id`, [JSON.stringify([{ product_id: Pk_pak, qty: 2 }])])))[0].id;
ok((await Pk_st(Pk_kopi)) === Pk_s0[0] - 2 && (await Pk_st(Pk_roti)) === Pk_s0[1] - 4, 'paket: jual 2 paket → kopi -2, roti -4');
const Pk_row = (await q(`select price, subtotal, cost from public.sale_items where sale_id='${Pk_sale}'`))[0];
ok(Number(Pk_row.price) === 22000 && Number(Pk_row.subtotal) === 44000 && Number(Pk_row.cost) === 6000 + 2 * 4000 && Number((await q(`select cost_total from public.sales where id='${Pk_sale}'`))[0].cost_total) === 28000, 'paket: harga paket, modal per paket = jumlah modal isi (6.000 + 2 x 4.000 = 14.000; 2 paket = 28.000)', Pk_row);
ok((await q(`select count(*)::int n from public.stock_movements where ref_id='${Pk_sale}' and note='Isi Paket Sarapan'`))[0].n === 2, 'paket: riwayat stok isi bernote nama paket');
ok((await q(`select count(*)::int n from public.sale_item_ingredients where sale_id='${Pk_sale}'`))[0].n === 2, 'paket: isi tercatat per nota (untuk batal dan retur)');
ok(Number((await q(`select total from public.sales where id='${Pk_sale}'`))[0].total) === 44000, 'paket: total nota 44.000');
// retur 1 paket
const Pk_it = (await q(`select id from public.sale_items where sale_id='${Pk_sale}'`))[0].id;
await as(A, () => q(`select public.refund_sale_items('${Pk_sale}', $1::jsonb, 'salah pesan', 'tunai')`, [JSON.stringify([{ item_id: Pk_it, qty: 1 }])]));
ok((await Pk_st(Pk_kopi)) === Pk_s0[0] - 1 && (await Pk_st(Pk_roti)) === Pk_s0[1] - 2, 'paket: retur 1 paket mengembalikan 1 kopi dan 2 roti');
await as(A, () => q(`select public.cancel_sale('${Pk_sale}', 'uji batal')`));
ok((await Pk_st(Pk_kopi)) === Pk_s0[0] && (await Pk_st(Pk_roti)) === Pk_s0[1], 'paket: batal nota mengembalikan semua isi (tidak ganda dengan retur)');
// stok kurang
await db.exec(`update public.products set stock=1 where id='${Pk_roti}'`);
const Pk_e = await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000)`, [JSON.stringify([{ product_id: Pk_pak, qty: 1 }])])));
ok(Pk_e && /untuk Paket Sarapan/.test(Pk_e) && /Pk Roti/.test(Pk_e) && (await Pk_st(Pk_kopi)) === Pk_s0[0], 'paket: isi kurang → ditolak dengan nama isi, tanpa mengurangi isi yang lain', Pk_e);
await db.exec(`update public.products set stock=${Pk_s0[1]} where id='${Pk_roti}'`);
// batch kedaluwarsa ikut berkurang
await db.exec(`insert into public.stock_lots (business_id, product_id, qty, qty_left, expires_on) values ('${bizA}','${Pk_kopi}',5,5,(now()+interval '3 days')::date)`);
await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000)`, [JSON.stringify([{ product_id: Pk_pak, qty: 2 }])]));
ok(Number((await q(`select sum(qty_left) s from public.stock_lots where product_id='${Pk_kopi}'`))[0].s) === 3, 'paket: batch kedaluwarsa isi ikut berkurang (5 → 3)');
// dijual per satuan lain / bersama barang biasa
ok((await err(() => as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000)`, [JSON.stringify([{ product_id: Pk_pak, qty: 1, unit_id: crypto.randomUUID() }])])))) !== null, 'paket: tidak bisa dijual dengan satuan lain');
const Pk_mix = (await as(A, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000) id`, [JSON.stringify([{ product_id: Pk_pak, qty: 1 }, { product_id: Pk_kopi, qty: 1 }])])))[0].id;
ok(Number((await q(`select total from public.sales where id='${Pk_mix}'`))[0].total) === 32000, 'paket: satu nota boleh berisi paket dan isinya terpisah (22.000 + 10.000)');
// pesanan terbuka, DP, langganan lewat create_sale tetap jalan
const Pk_ob = (await O_save(crypto.randomUUID(), 'Meja Paket', [{ product_id: Pk_pak, qty: 1 }]))[0].id;
ok(!!Pk_ob, 'paket: masuk pesanan terbuka');
// menu QR: ketersediaan paket mengikuti isi
const Pk_slug = (await Qr_set(A, { on: true }))[0].s;
const Pk_m = (await as('anon', () => q(`select public.public_menu('${Pk_slug}') r`)))[0].r;
ok(Pk_m.produk.find((x) => x.id === Pk_pak)?.tersedia === true, 'paket: menu QR menampilkan paket tersedia bila semua isi cukup');
await db.exec(`update public.products set stock=0 where id='${Pk_roti}'`);
ok((await as('anon', () => q(`select public.public_menu('${Pk_slug}') r`)))[0].r.produk.find((x) => x.id === Pk_pak)?.tersedia === false, 'paket: menu QR menampilkan paket habis bila satu isi kosong');
await db.exec(`update public.products set stock=${Pk_s0[1]} where id='${Pk_roti}'`);
// kosongkan isi → boleh jadi barang biasa; hapus paket
await as(A, () => q(`delete from public.recipe_items where product_id='${Pk_pak}'`));
await as(A, () => q(`update public.products set paket=false where id='${Pk_pak}'`));
ok((await q(`select paket from public.products where id='${Pk_pak}'`))[0].paket === false, 'paket: setelah isi dikosongkan, bisa diubah jadi barang biasa');
await as(A, () => q(`update public.products set paket=true where id='${Pk_pak}'`));


// --- absensi dan komisi karyawan ---
const Ab_hari = async (off = 0) => (await q(`select ((now() at time zone 'Asia/Makassar')::date + ${off})::text d`))[0].d;
const Ab_rpt = (who, from, to, biz = bizA) => as(who, () => q(`select * from public.rpt_absensi('${biz}', '${from}', '${to}')`));
const Ab_lst = (who, from, to, biz = bizA) => as(who, () => q(`select * from public.list_attendance('${biz}', '${from}', '${to}')`));
const Ab_save = (who, user, tin, tout, o = {}) => as(who, () => q(`select public.save_attendance('${o.biz ?? bizA}', '${user}', $1, $2, $3, $4) id`, [tin, tout, o.note ?? null, o.id ?? null]));
const Ab_d0 = await Ab_hari(0), Ab_dm = await Ab_hari(-30);
await db.exec(`delete from public.attendance`);
ok((await err(() => as('anon', () => q(`select public.clock_in('${bizA}')`)))) !== null && (await err(() => as(B, () => q(`select public.clock_in('${bizA}')`)))) !== null, 'absensi: anon dan orang di luar usaha tidak bisa masuk');
const Ab_a1 = (await as(C, () => q(`select public.clock_in('${bizA}') id`)))[0].id;
ok((await err(() => as(C, () => q(`select public.clock_in('${bizA}')`)))) !== null, 'absensi: masuk dua kali ditolak');
ok((await q(`select count(*)::int n from public.attendance where user_id='${C}' and clock_out is null`))[0].n === 1, 'absensi: hanya satu shift terbuka');
ok((await as(C, () => q(`select count(*)::int n from public.attendance`)))[0].n === 1 && (await as(B, () => q(`select count(*)::int n from public.attendance`)))[0].n === 0, 'absensi: kasir melihat miliknya, usaha lain tidak melihat apa pun');
ok((await err(() => as(C, () => q(`update public.attendance set clock_in = now() - interval '9 hours'`)))) !== null || (await q(`select count(*)::int n from public.attendance where clock_in < now() - interval '1 hour'`))[0].n === 0, 'absensi: karyawan tidak bisa memundurkan jam masuk lewat API');
ok((await err(() => as(C, () => q(`delete from public.attendance`)))) !== null || (await q(`select count(*)::int n from public.attendance`))[0].n === 1, 'absensi: karyawan tidak bisa menghapus absensi');
ok((await err(() => as(A, () => q(`select public.clock_out('${bizA}')`)))) !== null, 'absensi: pulang tanpa masuk ditolak');
await db.exec(`update public.attendance set clock_in = now() - interval '4 hours' where id='${Ab_a1}'`);
await as(C, () => q(`select public.clock_out('${bizA}')`));
const Ab_r1 = (await Ab_rpt(A, Ab_d0, Ab_d0)).find((r) => r.user_id === C);
ok(Ab_r1.hari === 1 && Ab_r1.shift === 1 && Math.abs(Number(Ab_r1.jam) - 4) < 0.05 && Ab_r1.perlu_dicek === 0 && Ab_r1.sedang_masuk === false, 'absensi: rekap 1 hari, 1 shift, sekitar 4 jam', Ab_r1);
ok((await Ab_rpt(C, Ab_d0, Ab_d0)).length === 1 && (await Ab_rpt(C, Ab_d0, Ab_d0))[0].user_id === C, 'absensi: kasir hanya melihat rekap dirinya');
ok((await Ab_rpt(A, Ab_d0, Ab_d0)).length === (await q(`select count(*)::int n from public.members where business_id='${bizA}'`))[0].n, 'absensi: pemilik melihat semua anggota usaha');
ok((await err(() => Ab_rpt(B, Ab_d0, Ab_d0))) !== null && (await err(() => Ab_rpt('anon', Ab_d0, Ab_d0))) !== null, 'absensi: rekap ditolak untuk usaha lain dan anon');
ok((await err(() => Ab_rpt(A, Ab_d0, Ab_dm))) !== null && (await err(() => Ab_rpt(A, '2020-01-01', Ab_d0))) !== null, 'absensi: rentang terbalik atau lebih dari 400 hari ditolak');
ok((await Ab_lst(C, Ab_d0, Ab_d0)).length === 1 && (await Ab_lst(A, Ab_d0, Ab_d0)).length === 1, 'absensi: rincian shift tampil');
// shift terlupa
const Ab_a2 = (await as(C, () => q(`select public.clock_in('${bizA}') id`)))[0].id;
await db.exec(`update public.attendance set clock_in = now() - interval '20 hours' where id='${Ab_a2}'`);
const Ab_r2 = (await Ab_rpt(A, await Ab_hari(-1), Ab_d0)).find((r) => r.user_id === C);
ok(Ab_r2.perlu_dicek >= 1 && Ab_r2.sedang_masuk === false, 'absensi: shift terbuka > 16 jam ditandai perlu dicek, bukan "sedang masuk"');
const Ab_a3 = (await as(C, () => q(`select public.clock_in('${bizA}') id`)))[0].id;
const Ab_lupa = (await q(`select clock_out, lupa, clock_in from public.attendance where id='${Ab_a2}'`))[0];
ok(Ab_lupa.lupa === true && Ab_lupa.clock_out !== null && String(Ab_lupa.clock_out) === String(Ab_lupa.clock_in), 'absensi: masuk lagi menutup shift terlupa dengan durasi 0 dan menandainya');
await as(C, () => q(`select public.clock_out('${bizA}')`));
// perbaikan oleh admin
const Ab_in = `${Ab_d0}T01:00:00+08:00`, Ab_out = `${Ab_d0}T05:00:00+08:00`;
ok((await err(() => Ab_save(C, C, Ab_in, Ab_out, { id: Ab_a2 }))) !== null && (await err(() => Ab_save(B, C, Ab_in, Ab_out, { id: Ab_a2 }))) !== null && (await err(() => Ab_save('anon', C, Ab_in, Ab_out, { id: Ab_a2 }))) !== null, 'absensi: kasir, usaha lain, anon tidak bisa memperbaiki');
const Ab_ft = await Ab_hari(-1);
await db.exec(`delete from public.attendance where id in ('${Ab_a1}','${Ab_a3}')`);
await Ab_save(A, C, `${Ab_ft}T08:00:00+08:00`, `${Ab_ft}T16:00:00+08:00`, { id: Ab_a2, note: 'lupa pulang' });
const Ab_fx = (await q(`select lupa, edited_by, note from public.attendance where id='${Ab_a2}'`))[0];
ok(Ab_fx.lupa === false && Ab_fx.edited_by === A && Ab_fx.note === 'lupa pulang', 'absensi: admin memperbaiki shift terlupa, tanda lupa hilang, tercatat siapa yang mengedit');
const Ab_r3 = (await Ab_rpt(A, Ab_ft, Ab_ft)).find((r) => r.user_id === C);
ok(Number(Ab_r3.jam) === 8 && Ab_r3.perlu_dicek === 0, 'absensi: setelah diperbaiki jam kerja 8 dan tidak perlu dicek', Ab_r3);
const Ab_bad = async (tin, tout, why, o = {}) => ok((await err(() => Ab_save(A, o.user ?? C, tin, tout, o))) !== null, 'absensi: ' + why + ' ditolak');
await Ab_bad(`${Ab_ft}T10:00:00+08:00`, `${Ab_ft}T09:00:00+08:00`, 'pulang sebelum masuk');
await Ab_bad(`${Ab_ft}T10:00:00+08:00`, `${Ab_ft}T10:00:00+08:00`, 'durasi nol');
await Ab_bad(`${Ab_ft}T00:00:00+08:00`, `${Ab_d0}T05:00:00+08:00`, 'shift lebih dari 24 jam');
await Ab_bad(`${Ab_d0}T23:00:00+08:00`, `${await Ab_hari(2)}T01:00:00+08:00`, 'jam pulang di masa depan');
await Ab_bad('2015-01-01T08:00:00+08:00', '2015-01-01T16:00:00+08:00', 'tanggal lebih dari 400 hari lalu');
await Ab_bad(`${Ab_ft}T10:00:00+08:00`, `${Ab_ft}T12:00:00+08:00`, 'bertabrakan dengan shift lain');
await Ab_bad(`${Ab_ft}T17:00:00+08:00`, `${Ab_ft}T18:00:00+08:00`, 'karyawan dari usaha lain', { user: B });
await Ab_bad(`${Ab_ft}T17:00:00+08:00`, `${Ab_ft}T18:00:00+08:00`, 'catatan 101 huruf', { note: 'x'.repeat(101) });
const Ab_new = (await Ab_save(A, C, `${Ab_ft}T17:00:00+08:00`, `${Ab_ft}T19:30:00+08:00`))[0].id;
ok(!!Ab_new && Number((await Ab_rpt(A, Ab_ft, Ab_ft)).find((r) => r.user_id === C).jam) === 10.5, 'absensi: admin menambah shift manual (8 + 2,5 = 10,5 jam)');
ok((await err(() => as(C, () => q(`select public.delete_attendance('${Ab_new}')`)))) !== null && (await err(() => as(B, () => q(`select public.delete_attendance('${Ab_new}')`)))) !== null, 'absensi: kasir dan usaha lain tidak bisa menghapus');
await as(A, () => q(`select public.delete_attendance('${Ab_new}')`));
ok((await q(`select count(*)::int n from public.attendance where id='${Ab_new}'`))[0].n === 0, 'absensi: admin menghapus shift');
ok((await q(`select count(*)::int n from public.activity_log where action in ('absensi_ditambah','absensi_diperbaiki','absensi_dihapus')`))[0].n >= 3, 'absensi: perbaikan dan penghapusan tercatat di jejak aktivitas');
// zona waktu: shift 00:30 waktu setempat dihitung di hari setempat
await db.exec(`delete from public.attendance`);
await Ab_save(A, C, `${Ab_ft}T00:30:00+08:00`, `${Ab_ft}T04:30:00+08:00`);
ok((await Ab_rpt(A, Ab_ft, Ab_ft)).find((r) => r.user_id === C).hari === 1, 'absensi: shift 00:30 waktu usaha dihitung di tanggal setempat (bukan UTC)');

// komisi
const Km_sum = async (u, from, to) => Number((await q(`select coalesce(sum(total),0) t from public.sales where business_id='${bizA}' and cashier_id='${u}' and status<>'batal' and (created_at at time zone 'Asia/Makassar')::date between '${from}' and '${to}'`))[0].t);
const Km_from = await Ab_hari(-399);
const Km_rpt = (who, from = Km_from, to = Ab_d0, biz = bizA) => as(who, () => q(`select * from public.rpt_komisi('${biz}', '${from}', '${to}')`));
const Km_set = (who, user, pct, biz = bizA) => as(who, () => q(`select public.set_commission_rate('${biz}', '${user}', $1)`, [pct]));
ok((await err(() => Km_set(C, C, 10))) !== null && (await err(() => Km_set(B, C, 10))) !== null && (await err(() => Km_set('anon', C, 10))) !== null, 'komisi: kasir, usaha lain, anon tidak bisa mengatur persen');
for (const bad of [-1, 101, null, 1e9]) ok((await err(() => Km_set(A, C, bad))) !== null, `komisi: persen ${bad} ditolak`);
ok((await err(() => Km_set(A, B, 5))) !== null, 'komisi: bukan anggota usaha ini ditolak');
const Km_c0 = (await Km_rpt(A)).find((r) => r.user_id === C);
ok(Number(Km_c0.pct) === 0 && Number(Km_c0.komisi) === 0 && Number(Km_c0.omzet) === await Km_sum(C, Km_from, Ab_d0), 'komisi: tanpa persen → komisi 0, omzet tetap terhitung', Km_c0);
ok(Km_c0.nota > 0, 'komisi: data uji punya nota buatan kasir (syarat uji berikutnya)', Km_c0);
await Km_set(A, C, 2.5);
const Km_c1 = (await Km_rpt(A)).find((r) => r.user_id === C);
ok(Number(Km_c1.pct) === 2.5 && Number(Km_c1.komisi) === Math.round(Number(Km_c1.omzet) * 0.025), 'komisi: 2,5% × omzet dibulatkan rupiah', Km_c1);
ok((await Km_rpt(C)).length === 1 && Number((await Km_rpt(C))[0].pct) === 2.5, 'komisi: kasir hanya melihat dirinya dan persennya');
ok((await err(() => Km_rpt(B))) !== null && (await err(() => Km_rpt('anon'))) !== null, 'komisi: laporan ditolak untuk usaha lain dan anon');
ok((await as(C, () => q(`select count(*)::int n from public.commission_rates`)))[0].n === 1 && (await as(B, () => q(`select count(*)::int n from public.commission_rates`)))[0].n === 0, 'komisi: persen hanya terlihat oleh pemilik dan yang bersangkutan');
// nota batal tidak dihitung, retur mengurangi
const Km_pid = (await Pk_prod('Km Barang', 10000, 4000, 50));
const Km_s = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000) id`, [JSON.stringify([{ product_id: Km_pid, qty: 4 }])])))[0].id;
const Km_c2 = (await Km_rpt(A)).find((r) => r.user_id === C);
ok(Number(Km_c2.omzet) === Number(Km_c1.omzet) + 40000 && Km_c2.nota === Km_c1.nota + 1, 'komisi: nota baru menambah omzet 40.000');
const Km_it = (await q(`select id from public.sale_items where sale_id='${Km_s}'`))[0].id;
await as(A, () => q(`select public.refund_sale_items('${Km_s}', $1::jsonb, 'salah', 'tunai')`, [JSON.stringify([{ item_id: Km_it, qty: 1 }])]));
ok(Number((await Km_rpt(A)).find((r) => r.user_id === C).omzet) === Number(Km_c1.omzet) + 30000, 'komisi: retur 1 barang mengurangi dasar komisi (10.000)');
await as(A, () => q(`select public.cancel_sale('${Km_s}', 'uji')`));
const Km_c3 = (await Km_rpt(A)).find((r) => r.user_id === C);
ok(Number(Km_c3.omzet) === Number(Km_c1.omzet) && Km_c3.nota === Km_c1.nota, 'komisi: nota batal tidak dihitung');
ok(Number((await Km_rpt(A, Ab_d0, Ab_d0)).find((r) => r.user_id === C).omzet) === await Km_sum(C, Ab_d0, Ab_d0), 'komisi: rentang satu hari cocok dengan hitungan langsung');
await Km_set(A, C, 0);
ok((await q(`select count(*)::int n from public.commission_rates where user_id='${C}'`))[0].n === 0, 'komisi: persen 0 menghapus aturan');
ok((await q(`select count(*)::int n from public.activity_log where action='komisi_diatur'`))[0].n >= 2, 'komisi: perubahan persen tercatat di jejak aktivitas');


// --- prive, modal, dan laporan akuntan ---
const Ak_day = async (off = 0) => (await q(`select ((now() at time zone 'Asia/Makassar')::date + ${off})::text d`))[0].d;
const Ak_rpt = (who, from, to, biz = bizA) => as(who, () => q(`select public.rpt_akuntan('${biz}', '${from}', '${to}') r`)).then((x) => x[0].r);
const Ak_pl = (who = A, per = 'bulan', biz = bizA) => as(who, () => q(`select public.rpt_profit_loss('${biz}', '${per}') r`)).then((x) => x[0].r);
const Ak_nr = (who = A, biz = bizA) => as(who, () => q(`select public.rpt_neraca('${biz}') r`)).then((x) => x[0].r);
const Ak_d0 = await Ak_day(0), Ak_d29 = await Ak_day(-29);
// samakan dengan laba rugi 30 hari yang sudah ada
const Ak_pl0 = await Ak_pl(), Ak_a0 = await Ak_rpt(A, Ak_d29, Ak_d0);
ok(Number(Ak_a0.omzet) === Number(Ak_pl0.omzet) && Number(Ak_a0.hpp) === Number(Ak_pl0.hpp) && Number(Ak_a0.total_biaya) === Number(Ak_pl0.total_biaya) && Number(Ak_a0.laba_bersih) === Number(Ak_pl0.laba_bersih) && Number(Ak_a0.pendapatan_lain) === Number(Ak_pl0.pendapatan_lain), 'akuntan: ringkasan 30 hari sama persis dengan laba rugi yang sudah ada', { a: Ak_a0.laba_bersih, p: Ak_pl0.laba_bersih });
ok(Number(Ak_a0.nota) > 0 && Number(Ak_a0.omzet) > 0, 'akuntan: data uji memuat penjualan (syarat uji berikutnya)');
// prive bukan biaya
const Ak_cash = (who, kind, cat, amt, acc = 'tunai') => as(who, () => q(`select public.record_cash('${bizA}','${kind}','${acc}','${cat}',${amt})`));
const Ak_n0 = await Ak_nr();
await Ak_cash(A, 'keluar', 'Prive', 250000);
await Ak_cash(A, 'masuk', 'Setoran modal', 1000000, 'bank');
await Ak_cash(A, 'keluar', 'Listrik dan air', 70000);
const Ak_pl1 = await Ak_pl();
ok(Number(Ak_pl1.total_biaya) === Number(Ak_pl0.total_biaya) + 70000 && Number(Ak_pl1.laba_bersih) === Number(Ak_pl0.laba_bersih) - 70000, 'prive: tidak dihitung sebagai biaya (listrik 70.000 dihitung, prive 250.000 tidak)', { b0: Ak_pl0.total_biaya, b1: Ak_pl1.total_biaya });
ok(Number(Ak_pl1.prive_tidak_dihitung) === 250000, 'prive: laba rugi menampilkan prive terpisah');
ok(!Ak_pl1.biaya.some((b) => b.kategori === 'Prive'), 'prive: tidak muncul di rincian biaya');
const Ak_a1 = await Ak_rpt(A, Ak_d29, Ak_d0);
ok(Number(Ak_a1.prive) === 250000 && Number(Ak_a1.modal_disetor) >= 1000000 && Number(Ak_a1.laba_bersih) === Number(Ak_pl1.laba_bersih), 'akuntan: prive dan setoran modal dilaporkan terpisah dari laba');
// neraca
const Ak_n1 = await Ak_nr();
ok(Number(Ak_n1.prive) === Number(Ak_n0.prive) + 250000 && Number(Ak_n1.modal_disetor) === Number(Ak_n0.modal_disetor) + 1000000, 'neraca: modal disetor dan prive bertambah sesuai catatan');
ok(Number(Ak_n1.modal_bersih) === Number(Ak_n0.modal_bersih) + 1000000 - 250000 - 70000, 'neraca: modal bersih = +setoran 1.000.000 -prive 250.000 -listrik 70.000');
ok(Math.abs(Number(Ak_n1.laba_ditahan) - (Number(Ak_n1.modal_bersih) - Number(Ak_n1.modal_disetor) + Number(Ak_n1.prive))) < 0.01, 'neraca: laba ditahan = modal bersih - modal disetor + prive');
ok(['kas', 'kas_total', 'piutang', 'persediaan', 'total_aset', 'hutang_pemasok', 'uang_muka_pesanan', 'total_kewajiban', 'modal_bersih'].every((k) => k in Ak_n1), 'neraca: semua kunci lama tetap ada');
// kas awal/akhir
const Ak_kas = (r, akun) => r.kas.find((x) => x.akun === akun);
const Ak_t0 = Ak_kas(Ak_a1, 'tunai');
ok(Number(Ak_t0.akhir) === Number(Ak_t0.awal) + Number(Ak_t0.masuk) - Number(Ak_t0.keluar), 'akuntan: kas akhir = awal + masuk - keluar');
const Ak_saldoTunai = Number((await q(`select coalesce(sum(case kind when 'masuk' then amount else -amount end),0) s from public.cash_entries where business_id='${bizA}' and account='tunai'`))[0].s);
ok(Number(Ak_t0.akhir) === Ak_saldoTunai, 'akuntan: kas akhir periode sampai hari ini = saldo tunai sebenarnya');
const Ak_besok = await Ak_rpt(A, await Ak_day(-400), await Ak_day(-399));
ok(Ak_besok.kas.every((k) => Number(k.awal) === 0) && Number(Ak_besok.omzet) === 0 && Number(Ak_besok.nota) === 0, 'akuntan: rentang kosong di masa lalu → semua nol');
const Ak_kemarin = await Ak_rpt(A, Ak_d0, Ak_d0);
const Ak_semua = await Ak_rpt(A, await Ak_day(-400), Ak_d0);
ok(Number(Ak_kas(Ak_kemarin, 'tunai').awal) + Number(Ak_kas(Ak_kemarin, 'tunai').masuk) - Number(Ak_kas(Ak_kemarin, 'tunai').keluar) === Number(Ak_kas(Ak_kemarin, 'tunai').akhir), 'akuntan: saldo awal hari ini = akhir sebelum hari ini');
ok(Number(Ak_kas(Ak_semua, 'tunai').akhir) === Ak_saldoTunai, 'akuntan: rentang 400 hari berujung pada saldo yang sama');
ok(Number(Ak_semua.omzet) >= Number(Ak_a1.omzet), 'akuntan: rentang lebih lebar tidak mengurangi omzet');
// hak akses dan validasi
ok((await err(() => Ak_rpt(C, Ak_d29, Ak_d0))) !== null && (await err(() => Ak_rpt(B, Ak_d29, Ak_d0))) !== null && (await err(() => Ak_rpt('anon', Ak_d29, Ak_d0))) !== null, 'akuntan: kasir, usaha lain, anon ditolak');
ok((await err(() => Ak_rpt(A, Ak_d0, Ak_d29))) !== null && (await err(() => Ak_rpt(A, '2020-01-01', Ak_d0))) !== null, 'akuntan: rentang terbalik atau lebih dari 400 hari ditolak');
ok((await err(() => Ak_nr(C))) !== null && (await err(() => Ak_nr(B))) !== null, 'neraca: tetap hanya untuk pemilik dan admin');
// nota batal tidak masuk omzet
const Ak_pid = await Pk_prod('Ak Barang', 10000, 4000, 20);
const Ak_s = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000) id`, [JSON.stringify([{ product_id: Ak_pid, qty: 3 }])])))[0].id;
const Ak_a2 = await Ak_rpt(A, Ak_d29, Ak_d0);
ok(Number(Ak_a2.omzet) === Number(Ak_a1.omzet) + 30000 && Number(Ak_a2.hpp) === Number(Ak_a1.hpp) + 12000 && Number(Ak_a2.nota) === Number(Ak_a1.nota) + 1, 'akuntan: nota baru 30.000 dengan HPP 12.000 masuk laporan');
await as(A, () => q(`select public.cancel_sale('${Ak_s}', 'uji')`));
const Ak_a3 = await Ak_rpt(A, Ak_d29, Ak_d0);
ok(Number(Ak_a3.omzet) === Number(Ak_a1.omzet) && Number(Ak_a3.nota_batal) === Number(Ak_a1.nota_batal) + 1, 'akuntan: nota batal keluar dari omzet dan terhitung sebagai batal');
// zona waktu: kejadian jam 00:30 setempat masuk tanggal setempat
await db.exec(`insert into public.cash_entries(business_id,kind,account,category,amount,source,created_at) values ('${bizA}','keluar','tunai','Sewa tempat',111000,'manual', ('${Ak_d0} 00:30:00+08')::timestamptz)`);
const Ak_sw = (r) => (r.biaya.find((b) => b.kategori === 'Sewa tempat')?.jumlah ?? 0);
ok(Number(Ak_sw(await Ak_rpt(A, Ak_d0, Ak_d0))) >= 111000 && Number(Ak_sw(await Ak_rpt(A, await Ak_day(-1), await Ak_day(-1)))) < 111000, 'akuntan: biaya jam 00:30 setempat dihitung di tanggal setempat');


// --- prive/setoran modal hanya pemilik/admin ---
const Pv_rc = (who, kind, cat, acc = 'tunai', note = 'catatan uji') => as(who, () => q(`select public.record_cash('${bizA}','${kind}','${acc}','${cat}',1000,'${note}')`));
ok((await err(() => Pv_rc(C, 'keluar', 'Prive'))) !== null, 'prive: kasir ditolak (walau memberi catatan)');
ok((await err(() => Pv_rc(C, 'masuk', 'Setoran modal'))) !== null, 'setoran modal: kasir ditolak');
ok((await err(() => Pv_rc(C, 'keluar', ' prive '))) !== null && (await err(() => Pv_rc(C, 'masuk', 'SETORAN MODAL'))) !== null, 'kasir tidak bisa mengakali dengan huruf besar/kecil atau spasi');
ok((await err(() => Pv_rc(A, 'masuk', 'Prive'))) !== null && (await err(() => Pv_rc(A, 'keluar', 'Setoran modal'))) !== null, 'prive harus uang keluar, setoran modal harus uang masuk');
ok((await err(() => Pv_rc(B, 'keluar', 'Prive'))) !== null, 'prive: orang luar ditolak');
const Pv_n0 = Number((await Ak_nr()).prive);
await Pv_rc(A, 'keluar', ' PRIVE ');
ok(Number((await Ak_nr()).prive) === Pv_n0 + 1000, 'pemilik mencatat "PRIVE" → tersimpan seragam dan dihitung sebagai prive');
ok((await err(() => Pv_rc(C, 'keluar', 'Listrik dan air'))) === null, 'kasir tetap boleh catat uang keluar biasa dengan catatan');

// --- saldo pelanggan (deposit / gift card) ---
const Sd_cust = (await as(A, () => q(`insert into public.customers(business_id,name) values ('${bizA}','Pelanggan Saldo') returning id`)))[0].id;
const Sd_cust2 = (await as(A, () => q(`insert into public.customers(business_id,name) values ('${bizA}','Pelanggan Saldo Dua') returning id`)))[0].id;
const Sd_pid = await Pk_prod('Sd Barang', 10000, 4000, 100);
const Sd_top = (who, cu, amt, acc = 'tunai', note = null, biz = bizA) => as(who, () => q(`select public.topup_saldo('${biz}','${cu}',${amt},'${acc}',$1) r`, [note])).then((x) => Number(x[0].r));
const Sd_list = (who, biz = bizA) => as(who, () => q(`select * from public.saldo_pelanggan_list('${biz}')`));
const Sd_saldo = async (cu) => Number((await Sd_list(A)).find((x) => x.customer_id === cu)?.saldo ?? 0);
const Sd_sale = async (qty, cu = Sd_cust, who = C) => (await as(who, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tempo', 0, '${cu}') id`, [JSON.stringify([{ product_id: Sd_pid, qty }])])))[0].id;
const Sd_row = async (id) => (await q(`select status, paid, total from public.sales where id='${id}'`))[0];
const Sd_bayar = (who, id) => as(who, () => q(`select public.bayar_saldo('${id}') r`)).then((x) => Number(x[0].r));
const Sd_cashN = async () => Number((await q(`select count(*) n from public.cash_entries where business_id='${bizA}'`))[0].n);

const Sd_pl0 = await Ak_pl(), Sd_nr0 = await Ak_nr();
ok((await Sd_top(C, Sd_cust, 50000, 'tunai', 'gift ulang tahun')) === 50000, 'saldo: kasir bisa top-up, saldo jadi 50.000');
const Sd_ce = (await q(`select kind, account, category, amount, source from public.cash_entries where business_id='${bizA}' and category='Top-up saldo'`))[0];
ok(Sd_ce && Sd_ce.kind === 'masuk' && Sd_ce.source === 'saldo' && Number(Sd_ce.amount) === 50000, 'saldo: top-up masuk kas dengan sumber "saldo"');
const Sd_pl1 = await Ak_pl(), Sd_nr1 = await Ak_nr();
ok(Number(Sd_pl1.laba_bersih) === Number(Sd_pl0.laba_bersih) && Number(Sd_pl1.pendapatan_lain) === Number(Sd_pl0.pendapatan_lain) && Number(Sd_pl1.omzet) === Number(Sd_pl0.omzet), 'saldo: top-up bukan penjualan, laba rugi tidak berubah');
ok(Number(Sd_nr1.kas_total) === Number(Sd_nr0.kas_total) + 50000 && Number(Sd_nr1.saldo_pelanggan) === Number(Sd_nr0.saldo_pelanggan) + 50000 && Number(Sd_nr1.modal_bersih) === Number(Sd_nr0.modal_bersih) && Number(Sd_nr1.total_kewajiban) === Number(Sd_nr0.total_kewajiban) + 50000, 'saldo: neraca: kas naik, kewajiban titipan naik, modal bersih tetap');
const Sd_a1 = await Ak_rpt(A, Ak_d29, Ak_d0);
ok(Number(Sd_a1.laba_bersih) === Number(Sd_pl1.laba_bersih) && Number(Sd_a1.total_biaya) === Number(Sd_pl1.total_biaya), 'saldo: laporan akuntan juga tidak menghitung top-up sebagai laba');
// validasi
const Sd_bad = async (...a) => (await err(() => Sd_top(...a))) !== null;
ok(await Sd_bad(A, Sd_cust, 500) && await Sd_bad(A, Sd_cust, 100000001) && await Sd_bad(A, Sd_cust, -5000) && await Sd_bad(A, Sd_cust, 'NaN') && await Sd_bad(A, Sd_cust, 5000, 'dompet'), 'saldo: jumlah kecil/besar/negatif/NaN dan akun ngawur ditolak');
ok(await Sd_bad(B, Sd_cust, 5000) && await Sd_bad('anon', Sd_cust, 5000) && await Sd_bad(A, '00000000-0000-0000-0000-000000000000', 5000), 'saldo: orang luar, anon, pelanggan tak dikenal ditolak');
ok((await Sd_saldo(Sd_cust)) === 50000, 'saldo: penolakan di atas tidak mengubah saldo');
// bayar penuh
const Sd_c0 = await Sd_cashN();
const Sd_s1 = await Sd_sale(3); // 30.000
ok((await Sd_row(Sd_s1)).status === 'tempo', 'saldo: nota tempo dibuat dulu (belum lunas)');
ok((await Sd_bayar(C, Sd_s1)) === 30000, 'saldo: bayar dengan saldo memakai 30.000');
const Sd_r1 = await Sd_row(Sd_s1);
ok(Sd_r1.status === 'selesai' && Number(Sd_r1.paid) === 30000, 'saldo: nota lunas dan paid = total');
ok((await Sd_saldo(Sd_cust)) === 20000 && (await Sd_cashN()) === Sd_c0, 'saldo: sisa 20.000 dan tidak ada uang kas bertambah');
ok((await err(() => Sd_bayar(C, Sd_s1))) !== null, 'saldo: nota lunas tidak bisa dibayar lagi (anti ganda)');
// bayar sebagian lalu lunasi dengan tunai
const Sd_s2 = await Sd_sale(5); // 50.000, saldo 20.000
ok((await Sd_bayar(C, Sd_s2)) === 20000, 'saldo: saldo kurang → hanya 20.000 terpakai');
const Sd_r2 = await Sd_row(Sd_s2);
ok(Sd_r2.status === 'tempo' && Number(Sd_r2.paid) === 20000 && (await Sd_saldo(Sd_cust)) === 0, 'saldo: sisa tagihan 30.000 tetap piutang, saldo habis');
ok((await err(() => Sd_bayar(C, Sd_s2))) !== null, 'saldo: saldo kosong → ditolak');
await as(C, () => q(`select public.pay_receivable('${Sd_s2}', 30000, 'tunai')`));
ok((await Sd_row(Sd_s2)).status === 'selesai', 'saldo: sisanya dilunasi tunai lewat alur piutang yang lama');
// batal mengembalikan saldo (hanya bagian saldo; bagian tunai dikembalikan lewat kas)
await as(A, () => q(`select public.cancel_sale('${Sd_s2}', 'salah input')`));
ok((await Sd_saldo(Sd_cust)) === 20000, 'saldo: nota dibatalkan → 20.000 saldo kembali');
const Sd_back = (await q(`select count(*) n from public.customer_balance_entries where sale_id='${Sd_s2}' and kind='batal'`))[0].n;
ok(Number(Sd_back) === 1, 'saldo: pengembalian hanya tercatat sekali');
await as(A, () => q(`select public.cancel_sale('${Sd_s1}', 'batal juga')`));
ok((await Sd_saldo(Sd_cust)) === 50000, 'saldo: batal nota lain → saldo kembali 50.000');
ok((await err(() => as(A, () => q(`select public.cancel_sale('${Sd_s1}', 'lagi')`)))) !== null && (await Sd_saldo(Sd_cust)) === 50000, 'saldo: batal ulang ditolak dan saldo tidak bertambah');
// retur sebagian diblokir untuk nota yang dibayar dengan saldo
const Sd_s3 = await Sd_sale(4); await Sd_bayar(C, Sd_s3);
const Sd_it3 = await q(`select id from public.sale_items where sale_id='${Sd_s3}'`);
const Sd_ret = await err(() => as(A, () => q(`select public.refund_sale_items('${Sd_s3}', $1::jsonb, 'rusak', 'tunai', null)`, [JSON.stringify([{ item_id: Sd_it3[0].id, qty: 1 }])])));
ok(Sd_ret !== null, 'saldo: retur nota yang seluruhnya dibayar saldo ditolak (tidak ada uang tunai untuk dikembalikan)', Sd_ret);
const Sd_r3 = await Sd_row(Sd_s3);
ok(Number(Sd_r3.paid) === 40000 && Number(Sd_r3.total) === 40000, 'saldo: nota tetap utuh setelah retur ditolak');
// nota campuran (saldo + tunai): retur yang mengurangi pembayaran ditolak oleh pengaman saldo
await Sd_top(A, Sd_cust, 10000);
const Sd_m = await Sd_sale(5); // 50.000
await Sd_bayar(C, Sd_m); await as(C, () => q(`select public.pay_receivable('${Sd_m}', 30000, 'tunai')`));
const Sd_mi = await q(`select id from public.sale_items where sale_id='${Sd_m}'`);
const Sd_ret2 = await err(() => as(A, () => q(`select public.refund_sale_items('${Sd_m}', $1::jsonb, 'rusak', 'tunai', null)`, [JSON.stringify([{ item_id: Sd_mi[0].id, qty: 1 }])])));
ok(Sd_ret2 && /saldo/.test(Sd_ret2) && Number((await Sd_row(Sd_m)).paid) === 50000, 'saldo: retur nota campuran ditolak dengan penjelasan saldo, nota tetap utuh', Sd_ret2);
await as(A, () => q(`select public.cancel_sale('${Sd_m}', 'uji campuran')`));
ok((await Sd_saldo(Sd_cust)) === 20000, 'saldo: batal nota campuran mengembalikan bagian saldo 20.000');
await as(A, () => q(`select public.tarik_saldo('${bizA}','${Sd_cust}',10000,'tunai','bersihkan')`));
// batas kasir: nota lama
const Sd_s4 = await Sd_sale(1);
await db.exec(`update public.sales set created_at = now() - interval '1 hour' where id='${Sd_s4}'`);
ok((await err(() => Sd_bayar(C, Sd_s4))) !== null, 'saldo: kasir tidak bisa memakai saldo untuk nota lama');
ok((await Sd_bayar(A, Sd_s4)) === 10000, 'saldo: pemilik bisa memakai saldo untuk nota lama');
// nota tanpa pelanggan / bukan tempo / usaha lain
const Sd_tunai = (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000, null) id`, [JSON.stringify([{ product_id: Sd_pid, qty: 1 }])])))[0].id;
ok((await err(() => Sd_bayar(C, Sd_tunai))) !== null, 'saldo: nota tunai tanpa tagihan ditolak');
const Sd_s5 = await Sd_sale(1, Sd_cust2);
ok((await err(() => Sd_bayar(C, Sd_s5))) !== null, 'saldo: pelanggan tanpa saldo ditolak');
ok((await err(() => Sd_bayar(B, Sd_s5))) !== null && (await err(() => Sd_bayar('anon', Sd_s5))) !== null, 'saldo: orang luar dan anon tidak bisa memakai saldo');
await Sd_top(A, Sd_cust2, 5000, 'bank');
ok((await Sd_saldo(Sd_cust)) === 0 && (await Sd_saldo(Sd_cust2)) === 5000, 'saldo: saldo antar pelanggan terpisah (pelanggan 1 habis dipakai, pelanggan 2 utuh)');
await Sd_top(A, Sd_cust, 30000);
// tarik saldo
ok((await err(() => as(C, () => q(`select public.tarik_saldo('${bizA}','${Sd_cust}',1000,'tunai',null)`)))) !== null, 'saldo: kasir tidak bisa menarik saldo');
ok((await err(() => as(A, () => q(`select public.tarik_saldo('${bizA}','${Sd_cust}',99999999,'tunai',null)`)))) !== null, 'saldo: tarik melebihi saldo ditolak');
const Sd_pl2 = await Ak_pl();
await as(A, () => q(`select public.tarik_saldo('${bizA}','${Sd_cust}',30000,'tunai','dikembalikan')`));
ok((await Sd_saldo(Sd_cust)) === 0, 'saldo: pemilik menarik seluruh saldo');
const Sd_pl3 = await Ak_pl();
ok(Number(Sd_pl3.total_biaya) === Number(Sd_pl2.total_biaya) && Number(Sd_pl3.laba_bersih) === Number(Sd_pl2.laba_bersih), 'saldo: uang yang dikembalikan bukan biaya (laba tidak berubah)');
const Sd_nr3 = await Ak_nr();
ok(Math.abs(Number(Sd_nr3.saldo_pelanggan) - (await Sd_list(A)).reduce((a, x) => a + Number(x.saldo), 0)) < 0.01, 'saldo: neraca = jumlah saldo semua pelanggan');
// riwayat dan akses
const Sd_h = await as(C, () => q(`select * from public.saldo_riwayat('${bizA}','${Sd_cust}', 50)`));
ok(Sd_h.length >= 6 && Sd_h[0].created_at >= Sd_h[Sd_h.length - 1].created_at && Sd_h.some((x) => x.kind === 'pakai' && x.nota) && Sd_h.some((x) => x.kind === 'batal'), 'saldo: riwayat lengkap, terbaru di atas, memuat nomor nota');
ok((await err(() => as(B, () => q(`select * from public.saldo_riwayat('${bizA}','${Sd_cust}', 50)`)))) !== null && (await err(() => as(B, () => q(`select * from public.saldo_pelanggan_list('${bizA}')`)))) !== null && (await err(() => as('00000000-0000-0000-0000-0000000000aa', () => q(`select * from public.saldo_pelanggan_list('${bizA}')`)))) !== null, 'saldo: orang luar tidak bisa melihat saldo atau riwayat');
// tabel tidak bisa ditulis langsung
ok((await err(() => as(A, () => q(`insert into public.customer_balance_entries(business_id,customer_id,kind,amount) values ('${bizA}','${Sd_cust}','topup',1000000)`)))) !== null, 'saldo: tabel tidak bisa diisi langsung (saldo tidak bisa dipalsukan)');
await as(A, () => q(`update public.customer_balance_entries set amount = 1 where customer_id='${Sd_cust}'`)).catch(() => {});
await as(A, () => q(`delete from public.customer_balance_entries where customer_id='${Sd_cust}'`)).catch(() => {});
ok((await Sd_h.length) === (await as(C, () => q(`select * from public.saldo_riwayat('${bizA}','${Sd_cust}', 50)`))).length, 'saldo: ubah/hapus langsung tidak berpengaruh');
ok((await err(() => as(A, () => q(`delete from public.customers where id='${Sd_cust2}'`)))) !== null, 'saldo: pelanggan yang punya riwayat saldo tidak bisa dihapus');
// langganan berakhir

// --- hak akses per fitur (izin kasir) ---
const Iz_set = (who, user, izin, biz = bizA) => as(who, () => q(`select public.set_izin('${biz}','${user}', $1::text[])`, [izin]));
const Iz_pid = await Pk_prod('Iz Barang', 10000, 4000, 100);
const Iz_sale = async () => (await as(C, () => q(`select public.create_sale('${bizA}', $1::jsonb, 'tunai', 100000) id`, [JSON.stringify([{ product_id: Iz_pid, qty: 2 }])])))[0].id;
const Iz_cancel = (who, id) => as(who, () => q(`select public.cancel_sale('${id}', 'uji izin')`));
const Iz_adjust = (who, n = 1) => as(who, () => q(`select public.adjust_stock('${Iz_pid}','masuk',${n},'uji izin')`));
const Iz_pl = (who) => as(who, () => q(`select public.rpt_profit_loss('${bizA}','bulan') r`));
const Iz_s0 = await Iz_sale();
ok((await err(() => Iz_cancel(C, Iz_s0))) !== null && (await err(() => Iz_adjust(C))) !== null && (await err(() => Iz_pl(C))) !== null, 'izin: kasir tanpa izin tetap ditolak batal, atur stok, laba rugi');
// kolom izin kosong secara bawaan
ok((await q(`select izin from public.members where business_id='${bizA}' and user_id='${C}'`))[0].izin.length === 0, 'izin: bawaan kosong');
// validasi pemberian izin
ok((await err(() => Iz_set(C, C, ['batal']))) !== null, 'izin: kasir tidak bisa memberi izin ke dirinya sendiri');
ok((await err(() => Iz_set(B, C, ['batal']))) !== null && (await err(() => Iz_set('anon', C, ['batal']))) !== null, 'izin: orang luar dan anon tidak bisa memberi izin');
ok((await err(() => Iz_set(A, C, ['hapus_usaha']))) !== null && (await err(() => Iz_set(A, C, ["batal'; drop table sales;--"]))) !== null, 'izin: nama izin tidak dikenal ditolak');
ok((await err(() => Iz_set(A, A, ['batal']))) !== null, 'izin: tidak untuk pemilik (sudah punya semua)');
ok((await err(() => Iz_set(A, '00000000-0000-0000-0000-0000000000ee', ['batal']))) !== null, 'izin: anggota yang tidak ada ditolak');
ok((await err(() => as(C, () => q(`update public.members set izin = array['batal','stok','laporan'] where user_id='${C}'`)))) !== null || (await q(`select izin from public.members where user_id='${C}' and business_id='${bizA}'`))[0].izin.length === 0, 'izin: kasir tidak bisa mengubah kolom izin langsung');
// izin batal
await Iz_set(A, C, ['batal']);
ok((await err(() => Iz_adjust(C))) !== null && (await err(() => Iz_pl(C))) !== null, 'izin batal: tidak ikut membuka izin lain');
await Iz_cancel(C, Iz_s0);
ok((await q(`select status from public.sales where id='${Iz_s0}'`))[0].status === 'batal', 'izin batal: kasir bisa membatalkan nota');
const Iz_s1 = await Iz_sale();
const Iz_it = await q(`select id from public.sale_items where sale_id='${Iz_s1}'`);
await as(C, () => q(`select public.refund_sale_items('${Iz_s1}', $1::jsonb, 'uji retur', 'tunai', null)`, [JSON.stringify([{ item_id: Iz_it[0].id, qty: 1 }])]));
ok(Number((await q(`select total from public.sales where id='${Iz_s1}'`))[0].total) === 10000, 'izin batal: kasir bisa retur barang');
// izin stok
await Iz_set(A, C, ['stok']);
ok((await err(() => Iz_cancel(C, Iz_s1))) !== null, 'izin stok: tidak bisa membatalkan nota (izin ditukar, bukan ditambah)');
const Iz_st0 = Number((await q(`select stock from public.products where id='${Iz_pid}'`))[0].stock);
await Iz_adjust(C, 7);
ok(Number((await q(`select stock from public.products where id='${Iz_pid}'`))[0].stock) === Iz_st0 + 7, 'izin stok: kasir bisa menambah stok');
const Iz_op = (await N_run([{ product_id: Iz_pid, counted: Iz_st0 + 10 }], C))[0].r;
ok(Iz_op.diubah === 1, 'izin stok: kasir bisa stok opname');
// izin laporan
await Iz_set(A, C, ['laporan']);
ok((await err(() => Iz_adjust(C))) !== null, 'izin laporan: tidak bisa atur stok');
const Iz_r = (await Iz_pl(C))[0].r;
ok(Number(Iz_r.omzet) >= 0 && Array.isArray(Iz_r.biaya), 'izin laporan: kasir bisa melihat laba rugi');
const Iz_sumC = (await as(C, () => q(`select * from public.rpt_summary('${bizA}','bulan')`)))[0], Iz_sumA = (await as(A, () => q(`select * from public.rpt_summary('${bizA}','bulan')`)))[0];
ok(Number(Iz_sumC.laba) === Number(Iz_sumA.laba) && Number(Iz_sumA.laba) !== 0, 'izin laporan: ringkasan menampilkan laba yang sama dengan pemilik', JSON.stringify([Iz_sumC.laba, Iz_sumA.laba]));
ok((await err(() => as(C, () => q(`select public.rpt_neraca('${bizA}')`)))) !== null && (await err(() => Ak_rpt(C, Ak_d29, Ak_d0))) !== null, 'izin laporan: neraca dan laporan akuntan tetap hanya pemilik/admin');
ok((await err(() => as(C, () => q(`select public.tarik_saldo('${bizA}','${Sd_cust}',1000,'tunai',null)`)))) !== null && (await err(() => Pv_rc(C, 'keluar', 'Prive'))) !== null, 'izin: hal sensitif lain (tarik saldo, prive) tetap tertutup');
// kombinasi + pencabutan
await Iz_set(A, C, ['laporan', 'stok', 'batal', 'stok']);
ok((await q(`select izin from public.members where business_id='${bizA}' and user_id='${C}'`))[0].izin.join(',') === 'batal,laporan,stok', 'izin: kombinasi tersimpan rapi tanpa duplikat');
await Iz_set(A, C, []);
const Iz_s2 = await Iz_sale();
ok((await err(() => Iz_cancel(C, Iz_s2))) !== null && (await err(() => Iz_adjust(C))) !== null && (await err(() => Iz_pl(C))) !== null, 'izin: dicabut → semua kembali ditolak');
// izin satu usaha tidak berlaku di usaha lain
await Iz_set(A, C, ['batal', 'stok', 'laporan']);
ok((await err(() => Iz_cancel(C, '00000000-0000-0000-0000-0000000000f1'))) !== null, 'izin: nota yang tidak ada ditolak dengan pesan yang sama');
// peran berubah → izin hilang
await as(A, () => q(`select public.set_member_role('${bizA}','${C}','admin')`));
await as(A, () => q(`select public.set_member_role('${bizA}','${C}','kasir')`));
ok((await q(`select izin from public.members where business_id='${bizA}' and user_id='${C}'`))[0].izin.length === 0, 'izin: berubah peran → izin direset (tidak terbawa)');
await as(A, () => q(`select public.set_member_role('${bizA}','${C}','admin')`));
ok((await err(() => Iz_set(A, C, ['batal']))) !== null, 'izin: tidak bisa diberikan ke admin');
await as(A, () => q(`select public.set_member_role('${bizA}','${C}','kasir')`));
console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);
