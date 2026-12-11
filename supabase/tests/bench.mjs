// Uji performa: data besar + rencana query (EXPLAIN) + waktu fungsi berat. Cari Seq Scan di tabel besar dan N+1 di dalam database.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
 create table auth.users (id uuid primary key default gen_random_uuid(), email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
 grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
for (const f of fs.readdirSync(new URL('../migrations/', import.meta.url)).sort()) await db.exec(fs.readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));
const U = '00000000-0000-0000-0000-00000000000a';
await db.exec(`insert into auth.users(id,email) values ('${U}','a@x.id')`);
const as = async (fn) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub','${U}',false); set role authenticated`); try { return await fn(); } finally { await db.exec('reset role'); } };
const q = async (s, p) => (await db.query(s, p)).rows;
const biz = (await as(() => q(`select public.create_business('Besar','retail') id`)))[0].id;
await db.exec(`update public.businesses set paid_until = now() + interval '1 year', plan_tier='bisnis' where id='${biz}'`);

const NP = 2000, NS = 30000;
await db.exec(`set session_replication_role = replica;
 insert into public.products(business_id,name,price,cost,stock,track_stock,min_stock,barcode)
   select '${biz}','Produk '||g, 1000+g, 700+g, (g%50), true, 10, 'BC'||g from generate_series(1,${NP}) g;
 insert into public.customers(business_id,name) select '${biz}','Pelanggan '||g from generate_series(1,500) g;
 insert into public.sales(business_id,number,created_at,method,status,subtotal,discount,total,paid,cost_total,customer_id,due_date)
   select '${biz}','N-'||g, now() - (g||' minutes')::interval, 'tunai'::public.pay_method, (case when g%40=0 then 'tempo' else 'selesai' end)::public.sale_status, 50000,0,50000, case when g%40=0 then 0 else 50000 end, 30000,
          case when g%40=0 then (select id from public.customers where business_id='${biz}' offset (g%500) limit 1) end, current_date - 3
   from generate_series(1,${NS}) g;
 insert into public.sale_items(business_id,sale_id,product_id,name,qty,price,cost,subtotal)
   select s.business_id, s.id, (select id from public.products where business_id=s.business_id offset (i*37 % ${NP}) limit 1), 'Produk', 2, 25000, 15000, 50000
   from (select * from public.sales limit 60000) s, generate_series(1,1) i;
 insert into public.cash_entries(business_id,kind,account,category,amount,source,created_at)
   select '${biz}', 'masuk','tunai','Penjualan',50000,'sale', now() - (g||' minutes')::interval from generate_series(1,${NS}) g;
 set session_replication_role = origin; analyze;`);
console.log(`data: ${NP} produk, ${NS} nota, ${(await q('select count(*)::int n from public.sale_items'))[0].n} item, ${NS} kas`);

const waktu = async (nama, fn) => { const t = performance.now(); await fn(); console.log(`${(performance.now() - t).toFixed(0).padStart(6)} ms  ${nama}`); };
const plan = async (nama, sql) => {
  const r = await as(() => q('explain (analyze, buffers off, costs off) ' + sql));
  const t = r.map((x) => x['QUERY PLAN']).join('\n');
  const seq = [...t.matchAll(/Seq Scan on (\w+)/g)].map((m) => m[1]).filter((x) => ['sales', 'sale_items', 'cash_entries', 'stock_movements', 'products', 'payments', 'activity_log'].includes(x));
  const ms = /Execution Time: ([\d.]+)/.exec(t)?.[1];
  console.log(`${String(Math.round(Number(ms))).padStart(6)} ms  ${nama}${seq.length ? '   <-- Seq Scan: ' + [...new Set(seq)].join(',') : ''}`);
  return t;
};
console.log('\n== Query yang dipakai halaman ==');
await plan('beranda: rpt_summary', `select * from public.rpt_summary('${biz}','hari')`);
await plan('beranda: rpt_top', `select * from public.rpt_top('${biz}','bulan',5)`);
await plan('beranda: stok menipis', `select id,name from public.v_low_stock where business_id='${biz}' order by stock limit 3`);
await plan('beranda: piutang (tempo)', `select id,total,paid,due_date from public.sales where business_id='${biz}' and status='tempo'`);
await plan('riwayat: 50 nota terbaru', `select id, number, total, status, method, created_at from public.sales where business_id='${biz}' order by created_at desc limit 50`);
await plan('laporan bulan: rpt_series', `select * from public.rpt_series('${biz}','bulan')`);
await plan('kas: saldo', `select * from public.rpt_cash_balance('${biz}')`);
await plan('kas: arus bulan', `select * from public.rpt_cash_flow('${biz}','bulan')`);
await plan('struk: item nota', `select id, name, qty, price, subtotal from public.sale_items where sale_id=(select id from public.sales where business_id='${biz}' limit 1)`);
await plan('kasir: daftar produk aktif', `select id,name,price,stock from public.products where business_id='${biz}' and active order by name`);
await plan('pelanggan: piutang per pelanggan', `select customer_id,total,paid from public.sales where business_id='${biz}' and status='tempo'`);
await plan('laba rugi bulan', `select public.rpt_profit_loss('${biz}','bulan')`);
await plan('CRM: statistik semua pelanggan', `select * from public.customer_stats('${biz}')`);
await plan('cari barcode', `select id, name, price from public.products where business_id='${biz}' and barcode='BC77'`);
await plan('nota per pelanggan (tempo)', `select id, total, paid from public.sales where business_id='${biz}' and customer_id=(select id from public.customers where business_id='${biz}' limit 1) and status='tempo'`);
await plan('batal nota: kas per ref_id', `select id, amount from public.cash_entries where ref_id=(select id from public.sales where business_id='${biz}' limit 1) and source='sale'`);
await plan('riwayat stok produk', `select id, qty from public.stock_movements where product_id=(select id from public.products where business_id='${biz}' limit 1) order by created_at desc limit 50`);
await plan('jejak aktivitas', `select id, action from public.activity_log where business_id='${biz}' order by created_at desc limit 50`);

console.log('\n== Fungsi berat (seluruhnya di dalam database) ==');
const ids = (await q(`select id from public.products where business_id='${biz}' limit 200`)).map((r) => r.id);
await db.exec(`update public.products set stock=100000 where business_id='${biz}'`);
await waktu('create_sale 1 item', () => as(() => q(`select public.create_sale('${biz}', $1::jsonb, 'tunai', 99999999) id`, [JSON.stringify([{ product_id: ids[0], qty: 1 }])])));
await waktu('create_sale 20 item', () => as(() => q(`select public.create_sale('${biz}', $1::jsonb, 'tunai', 99999999) id`, [JSON.stringify(ids.slice(0, 20).map((p) => ({ product_id: p, qty: 1 })))])));
await waktu('create_sale 200 item', () => as(() => q(`select public.create_sale('${biz}', $1::jsonb, 'tunai', 99999999) id`, [JSON.stringify(ids.map((p) => ({ product_id: p, qty: 1 })))])));
const baru = Array.from({ length: 500 }, (_, i) => ({ name: 'Impor ' + i, price: 1000, cost: 500, barcode: 'IMP' + i, stock: 5 }));
await waktu('import_products 500 baris', () => as(() => q(`select public.import_products('${biz}', $1::jsonb)`, [JSON.stringify(baru)])));
await waktu('update_products 500 baris (barcode)', () => as(() => q(`select public.update_products('${biz}', $1::jsonb)`, [JSON.stringify(baru.map((b) => ({ barcode: b.barcode, price: 2000 })))])));
await waktu('update_products 500 baris (nama)', () => as(() => q(`select public.update_products('${biz}', $1::jsonb)`, [JSON.stringify(baru.map((b) => ({ name: b.name, price: 3000 })))])));
const sid = (await q(`select s.id from public.sales s join public.sale_items i on i.sale_id=s.id where s.business_id='${biz}' group by s.id having count(*)>=1 order by s.created_at desc limit 1 offset 5`))[0].id;
await waktu('cancel_sale', () => as(() => q(`select public.cancel_sale('${sid}','uji performa')`)));
await waktu('delete_business (data besar)', () => as(() => q(`select public.delete_business('${biz}','Besar')`)));
