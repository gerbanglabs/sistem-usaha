-- 0009: paket cafe. Catatan per item, pajak dan service charge, bayar campuran, struk kustom.
-- Jalankan SETELAH 0001-0008.

-- ===== Pengaturan usaha =====
alter table public.businesses
  add column tax_pct       numeric(5,2) not null default 0 check (tax_pct >= 0 and tax_pct <= 30),
  add column service_pct   numeric(5,2) not null default 0 check (service_pct >= 0 and service_pct <= 30),
  add column address       text check (address is null or length(address) <= 200),
  add column phone         text check (phone is null or length(phone) <= 30),
  add column receipt_footer text check (receipt_footer is null or length(receipt_footer) <= 200);
grant update (tax_pct, service_pct, address, phone, receipt_footer) on public.businesses to authenticated;

-- ===== Kolom nota =====
-- total = subtotal - diskon + service + pajak (yang dibayar pelanggan).
-- net_total = total - pajak: dasar omzet, karena pajak bukan pendapatan usaha.
alter table public.sales
  add column service   numeric(14,2) not null default 0 check (service >= 0 and public.num_ok(service)),
  add column tax       numeric(14,2) not null default 0 check (tax >= 0 and public.num_ok(tax)),
  add column pay_split boolean not null default false,
  add column net_total numeric(14,2) generated always as (total - tax) stored;
alter table public.sale_items
  add column note text check (note is null or length(note) <= 100);
grant select (service, tax, pay_split, net_total) on public.sales to authenticated;
grant select (note) on public.sale_items to authenticated;

-- ===== Laporan memakai omzet tanpa pajak =====
create or replace function public.rpt_summary(p_business uuid, p_period text)
returns table (omzet numeric, laba numeric, trx bigint, prev_omzet numeric, piutang numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (select from_ts, to_ts from public.period_bounds(p_business, p_period))
  select
    coalesce(sum(s.net_total) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts), 0),
    case when public.has_role(p_business, array['owner','admin']::public.member_role[])
         then coalesce(sum(s.net_total - s.cost_total) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts), 0)
         else 0 end,
    count(*) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts),
    coalesce(sum(s.net_total) filter (where s.created_at >= b.from_ts - (b.to_ts - b.from_ts) and s.created_at < b.from_ts), 0),
    (select coalesce(sum(x.total - x.paid), 0) from public.sales x where x.business_id = p_business and x.status = 'tempo')
  from b
  left join public.sales s
    on s.business_id = p_business and s.status <> 'batal'
   and s.created_at >= b.from_ts - (b.to_ts - b.from_ts) and s.created_at < b.to_ts;
$$;

create or replace function public.rpt_series(p_business uuid, p_period text)
returns table (bucket timestamp, omzet numeric, trx bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (
    select from_ts, to_ts, bucket as unit,
           case bucket when 'hour' then interval '1 hour' else interval '1 day' end as step
    from public.period_bounds(p_business, p_period)
  ), t as (select bz.timezone as tz from public.businesses bz where bz.id = p_business),
  agg as (
    select date_trunc(b.unit, s.created_at at time zone t.tz) as k, sum(s.net_total) as omzet, count(*) as trx
    from b cross join t
    join public.sales s on s.business_id = p_business and s.status <> 'batal'
                       and s.created_at >= b.from_ts and s.created_at < b.to_ts
    group by 1
  )
  select gs.t, coalesce(a.omzet, 0), coalesce(a.trx, 0)
  from b cross join t
  cross join lateral generate_series(b.from_ts at time zone t.tz,
                                     (b.to_ts at time zone t.tz) - interval '1 second', b.step) as gs(t)
  left join agg a on a.k = gs.t
  order by gs.t;
$$;

create or replace function public.rpt_profit_loss(p_business uuid, p_period text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_from timestamptz; v_to timestamptz;
  v_omzet numeric; v_hpp numeric; v_lain numeric; v_biaya jsonb; v_total_biaya numeric; v_bahan numeric;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa melihat laba rugi' using errcode = '42501';
  end if;
  select pb.from_ts, pb.to_ts into v_from, v_to from public.period_bounds(p_business, p_period) pb;

  select coalesce(sum(s.net_total), 0), coalesce(sum(s.cost_total), 0) into v_omzet, v_hpp
    from public.sales s
   where s.business_id = p_business and s.status <> 'batal' and s.created_at >= v_from and s.created_at < v_to;

  select coalesce(sum(c.amount), 0) into v_lain
    from public.cash_entries c
   where c.business_id = p_business and c.kind = 'masuk' and c.source = 'manual' and c.category = 'Penjualan lain'
     and c.created_at >= v_from and c.created_at < v_to;

  select coalesce(jsonb_agg(jsonb_build_object('kategori', k, 'jumlah', j) order by j desc), '[]'::jsonb), coalesce(sum(j), 0)
    into v_biaya, v_total_biaya
    from (select c.category as k, sum(c.amount) as j from public.cash_entries c
           where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category <> 'Belanja bahan'
             and c.created_at >= v_from and c.created_at < v_to
           group by c.category) x;

  select coalesce(sum(c.amount), 0) into v_bahan
    from public.cash_entries c
   where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category = 'Belanja bahan'
     and c.created_at >= v_from and c.created_at < v_to;

  return jsonb_build_object(
    'omzet', v_omzet, 'pendapatan_lain', v_lain, 'hpp', v_hpp,
    'laba_kotor', v_omzet + v_lain - v_hpp,
    'biaya', v_biaya, 'total_biaya', v_total_biaya,
    'laba_bersih', v_omzet + v_lain - v_hpp - v_total_biaya,
    'belanja_bahan_tidak_dihitung', v_bahan);
end $$;

-- ===== Retur ikut menghitung ulang service dan pajak =====
create or replace function public.refund_sale_items(
  p_sale uuid, p_items jsonb, p_reason text, p_method public.pay_method default null, p_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid      uuid := auth.uid();
  v_s        public.sales%rowtype;
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_el       jsonb;
  v_ids      uuid[] := '{}';
  v_id       uuid;
  v_qty      numeric;
  v_si       public.sale_items%rowtype;
  v_new_qty  numeric;
  v_new_sub  numeric;
  v_ret_amt  numeric;
  v_sum_ret  numeric := 0;
  v_cost_ret numeric := 0;
  v_lines    jsonb := '[]'::jsonb;
  v_track    boolean;
  v_bal      numeric;
  v_left     int;
  v_subtotal numeric; v_disc numeric; v_total numeric;
  v_cash     numeric; v_paid numeric;
  v_method   public.pay_method;
  v_remain   numeric;
  v_pay      record;
  v_take     numeric;
  v_account  text;
  v_status   public.sale_status;
  v_rid      uuid;
  v_prev     jsonb;
  v_base_old numeric; v_base numeric; v_service numeric; v_tax numeric;
  v_result   jsonb;
begin
  select * into v_s from public.sales where id = p_sale for update;
  if not found or v_uid is null or not public.has_role(v_s.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Transaksi tidak ditemukan atau Anda tidak berhak mengembalikan barang' using errcode = '42501';
  end if;

  -- kiriman ulang dengan kunci yang sama: jawab hasil sebelumnya
  if p_id is not null then
    select result into v_prev from public.sale_returns where id = p_id and sale_id = p_sale;
    if found then return v_prev || jsonb_build_object('ulang', true); end if;
  end if;

  if v_s.status = 'batal' then raise exception 'Transaksi sudah dibatalkan'; end if;
  if length(v_reason) < 3 then raise exception 'Tulis alasan retur (minimal 3 huruf)'; end if;
  if length(v_reason) > 300 then raise exception 'Alasan terlalu panjang (maksimal 300 huruf)'; end if;
  if p_method = 'tempo' then raise exception 'Pengembalian uang lewat tunai, transfer, atau QRIS'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Pilih barang yang dikembalikan'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'Terlalu banyak baris (maksimal 200)'; end if;

  -- urutkan agar penguncian baris konsisten
  for v_el in select e from jsonb_array_elements(p_items) e order by e->>'item_id' loop
    begin
      v_id  := (v_el->>'item_id')::uuid;
      v_qty := (v_el->>'qty')::numeric;
    exception when others then
      raise exception 'Data barang retur tidak valid';
    end;
    if v_id is null or v_qty is null or not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000000 then
      raise exception 'Jumlah retur harus lebih dari nol';
    end if;
    if v_id = any (v_ids) then raise exception 'Barang yang sama dipilih dua kali'; end if;
    v_ids := v_ids || v_id;

    select * into v_si from public.sale_items where id = v_id and sale_id = p_sale for update;
    if not found then raise exception 'Barang tidak ditemukan di nota ini'; end if;
    if v_qty > v_si.qty then raise exception 'Jumlah retur % melebihi jumlah di nota (%)', v_si.name, v_si.qty; end if;

    v_new_qty := v_si.qty - v_qty;
    v_new_sub := case when v_new_qty = 0 then 0 else round(v_si.price * v_new_qty, 2) end;
    v_ret_amt := v_si.subtotal - v_new_sub;
    v_sum_ret := v_sum_ret + v_ret_amt;
    v_cost_ret := v_cost_ret + round(v_si.cost * v_qty, 2);
    v_lines := v_lines || jsonb_build_object('nama', v_si.name, 'qty', v_qty, 'jumlah', v_ret_amt);

    if v_new_qty = 0 then delete from public.sale_items where id = v_si.id;
    else update public.sale_items set qty = v_new_qty, subtotal = v_new_sub where id = v_si.id; end if;

    if v_si.product_id is not null then
      select p.track_stock into v_track from public.products p where p.id = v_si.product_id;
      if coalesce(v_track, false) then
        update public.products set stock = stock + v_qty where id = v_si.product_id returning stock into v_bal;
        insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
        values (v_s.business_id, v_si.product_id, 'batal', v_qty, v_bal, p_sale, 'Retur ' || v_s.number, v_uid);
      end if;
    end if;
  end loop;

  select count(*) into v_left from public.sale_items where sale_id = p_sale;
  if v_left = 0 then raise exception 'Semua barang dikembalikan. Gunakan "Batalkan transaksi" untuk membatalkan seluruh nota.'; end if;

  -- hitung ulang nota; potongan harga ikut mengecil sebanding
  v_subtotal := v_s.subtotal - v_sum_ret;
  v_disc  := case when v_s.subtotal > 0 then round(v_s.discount * v_subtotal / v_s.subtotal, 2) else 0 end;
  -- service charge dan pajak ikut mengecil sebanding dengan dasar pengenaannya
  v_base_old := v_s.subtotal - v_s.discount;
  v_base     := v_subtotal - v_disc;
  v_service  := case when v_base_old > 0 then round(v_s.service * v_base / v_base_old, 0) else 0 end;
  v_tax      := case when v_base_old > 0 then round(v_s.tax * v_base / v_base_old, 0) else 0 end;
  v_total := v_base + v_service + v_tax;
  if v_total < 0 or v_total > v_s.total then raise exception 'Perhitungan retur tidak valid'; end if;

  v_cash := greatest(0, v_s.paid - v_total);   -- uang yang harus dikembalikan (kelebihan bayar)
  v_paid := v_s.paid - v_cash;
  v_status := (case when v_paid >= v_total then 'selesai' else 'tempo' end)::public.sale_status;

  v_method := coalesce(p_method, (select pm.method from public.payments pm where pm.sale_id = p_sale order by pm.created_at desc limit 1), 'tunai');
  if v_cash > 0 then
    v_remain := v_cash;
    for v_pay in select id, amount from public.payments where sale_id = p_sale and method = v_method order by created_at desc, id loop
      exit when v_remain <= 0;
      v_take := least(v_pay.amount, v_remain);
      if v_take >= v_pay.amount then delete from public.payments where id = v_pay.id;
      else update public.payments set amount = amount - v_take where id = v_pay.id; end if;
      v_remain := v_remain - v_take;
    end loop;
    if v_remain > 0 then raise exception 'Pengembalian lewat % melebihi uang yang dibayar lewat cara itu', v_method; end if;
    v_account := case v_method when 'transfer' then 'bank' when 'qris' then 'ewallet' else 'tunai' end;
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (v_s.business_id, 'keluar', v_account, 'Retur penjualan', v_cash, 'Retur ' || v_s.number, 'refund', p_sale, v_uid);
  end if;

  update public.sales
     set subtotal = v_subtotal, discount = v_disc, service = v_service, tax = v_tax, total = v_total,
         cost_total = greatest(0, cost_total - v_cost_ret),
         paid = v_paid, received = case when received is null then null else greatest(0, received - v_cash) end,
         status = v_status
   where id = p_sale;

  v_rid := coalesce(p_id, gen_random_uuid());
  v_result := jsonb_build_object('id', v_rid, 'dikembalikan', v_cash, 'total_lama', v_s.total, 'total_baru', v_total, 'status', v_status);
  insert into public.sale_returns (id, business_id, sale_id, created_by, reason, method, refund, total_before, total_after, items, result)
  values (v_rid, v_s.business_id, p_sale, v_uid, v_reason, case when v_cash > 0 then v_method end, v_cash, v_s.total, v_total, v_lines, v_result);

  perform public.log_activity(v_s.business_id, 'retur_sebagian',
          jsonb_build_object('nomor', v_s.number, 'total_lama', v_s.total, 'total_baru', v_total, 'dikembalikan', v_cash, 'alasan', v_reason));
  return v_result;
end $$;

-- ===== Penjualan: catatan per item, pajak/service, bayar campuran =====
drop function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid);
create function public.create_sale(
  p_business uuid, p_items jsonb, p_method public.pay_method,
  p_paid numeric default 0, p_customer uuid default null,
  p_discount numeric default 0, p_due date default null, p_note text default null,
  p_id uuid default null, p_payments jsonb default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid      uuid := auth.uid();
  v_role     public.member_role;
  v_biz      public.businesses%rowtype;
  v_sale     uuid := coalesce(p_id, gen_random_uuid());
  v_existing uuid;
  v_number   text;
  v_it       record;
  v_prod     public.products%rowtype;
  v_rows     jsonb := '[]'::jsonb;
  v_line     numeric;
  v_subtotal numeric := 0;
  v_cost     numeric := 0;
  v_disc     numeric;
  v_base     numeric;
  v_service  numeric;
  v_tax      numeric;
  v_total    numeric;
  v_paid     numeric;
  v_received numeric;
  v_status   public.sale_status;
  v_pm       public.pay_method;
  v_main     public.pay_method;
  v_split    boolean := false;
  v_account  text;
  v_note     text := nullif(btrim(coalesce(p_note, '')), '');
  v_today    date;
  v_pay      record;
  v_sum      numeric;
  v_change   numeric;
  v_cash_amt numeric;
  v_inote    text;
begin
  select m.role into v_role from public.members m where m.business_id = p_business and m.user_id = v_uid;
  if v_uid is null or v_role is null then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang masih kosong';
  end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'Keranjang maksimal 200 baris'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where jsonb_typeof(e) <> 'object') then
    raise exception 'Isi keranjang tidak valid';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where length(coalesce(e->>'note', '')) > 100) then
    raise exception 'Catatan barang terlalu panjang (maksimal 100 huruf)';
  end if;
  if not public.num_ok(coalesce(p_discount, 0)) or coalesce(p_discount, 0) < 0 then raise exception 'Diskon tidak valid'; end if;
  if not public.num_ok(coalesce(p_paid, 0)) or coalesce(p_paid, 0) < 0 then raise exception 'Jumlah bayar tidak valid'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  if p_payments is not null and p_method = 'tempo' then raise exception 'Penjualan tempo tidak memakai pembayaran campuran'; end if;
  if p_payments is not null and (jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) not between 1 and 6
       or exists (select 1 from jsonb_array_elements(p_payments) e where jsonb_typeof(e) <> 'object')) then
    raise exception 'Data pembayaran tidak valid';
  end if;

  -- Permintaan ulang dengan kunci yang sama: serialkan, lalu kembalikan nota yang sudah ada
  if p_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
    select s.id into v_existing from public.sales s where s.id = p_id and s.business_id = p_business;
    if found then return v_existing; end if;
  end if;

  if p_customer is not null and not exists (
       select 1 from public.customers c where c.id = p_customer and c.business_id = p_business) then
    raise exception 'Pelanggan tidak ditemukan';
  end if;

  update public.businesses set sale_seq = sale_seq + 1 where id = p_business returning * into v_biz;
  v_number := 'NB-' || lpad(v_biz.sale_seq::text, 6, '0');
  v_today  := (now() at time zone v_biz.timezone)::date;

  -- Baris dengan barang sama tapi catatan berbeda tetap terpisah (mis. 1 less sugar, 1 normal)
  for v_it in
    select (e->>'product_id')::uuid as pid, nullif(btrim(coalesce(e->>'note', '')), '') as note, sum((e->>'qty')::numeric) as qty
    from jsonb_array_elements(p_items) e
    group by 1, 2 order by 1, 2
  loop
    if v_it.pid is null or not public.num_ok(v_it.qty) or v_it.qty <= 0 or v_it.qty > 1000000 then
      raise exception 'Jumlah barang tidak valid';
    end if;
    select * into v_prod from public.products p
      where p.id = v_it.pid and p.business_id = p_business and p.active for update;
    if not found then raise exception 'Barang tidak ditemukan atau sudah dinonaktifkan'; end if;

    if v_prod.track_stock then
      if v_prod.stock < v_it.qty and not v_biz.allow_negative_stock then
        raise exception 'Stok % tidak cukup (sisa %)', v_prod.name, trim_scale(v_prod.stock);
      end if;
      update public.products set stock = stock - v_it.qty where id = v_prod.id;
      insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, created_by)
      values (p_business, v_prod.id, 'jual', -v_it.qty, v_prod.stock - v_it.qty, v_sale, v_uid);
    end if;

    v_line     := round(v_prod.price * v_it.qty, 2);
    v_subtotal := v_subtotal + v_line;
    v_cost     := v_cost + round(v_prod.cost * v_it.qty, 2);
    v_rows := v_rows || jsonb_build_object(
      'product_id', v_prod.id, 'name', v_prod.name, 'qty', v_it.qty,
      'price', v_prod.price, 'cost', v_prod.cost, 'subtotal', v_line, 'note', v_it.note);
  end loop;

  v_disc    := least(coalesce(p_discount, 0), v_subtotal);
  v_base    := v_subtotal - v_disc;
  v_service := round(v_base * v_biz.service_pct / 100, 0);   -- dibulatkan ke rupiah penuh
  v_tax     := round((v_base + v_service) * v_biz.tax_pct / 100, 0);   -- pajak dikenakan atas harga + service
  v_total   := v_base + v_service + v_tax;

  if v_role = 'kasir' and v_disc > round(v_subtotal * v_biz.cashier_max_discount_pct / 100, 2) then
    raise exception 'Diskon kasir maksimal % persen dari subtotal', trim_scale(v_biz.cashier_max_discount_pct);
  end if;

  if p_method = 'tempo' then
    if p_customer is null then raise exception 'Pilih pelanggan untuk penjualan tempo'; end if;
    if p_due is not null and p_due < v_today then raise exception 'Jatuh tempo tidak boleh sebelum hari ini'; end if;
    v_paid     := least(greatest(coalesce(p_paid, 0), 0), v_total);
    v_received := v_paid;
    v_pm       := 'tunai';
    v_main     := 'tempo';
    v_status   := (case when v_paid >= v_total then 'selesai' else 'tempo' end)::public.sale_status;
  elsif p_payments is not null then
    -- Bayar campuran: gabungkan per cara, jumlah harus cukup, kembalian hanya dari bagian tunai
    for v_pay in
      select e->>'method' as method, sum((e->>'amount')::numeric) as amt
      from jsonb_array_elements(p_payments) e group by 1
    loop
      if v_pay.method not in ('tunai', 'transfer', 'qris') then raise exception 'Cara bayar tidak dikenal'; end if;
      if not public.num_ok(v_pay.amt) or v_pay.amt <= 0 or v_pay.amt > 100000000000 then raise exception 'Jumlah pembayaran tidak valid'; end if;
    end loop;
    select coalesce(sum((e->>'amount')::numeric), 0) into v_sum from jsonb_array_elements(p_payments) e;
    if v_sum < v_total then raise exception 'Total pembayaran kurang dari tagihan'; end if;
    v_change   := v_sum - v_total;
    select coalesce(sum((e->>'amount')::numeric), 0) into v_cash_amt from jsonb_array_elements(p_payments) e where e->>'method' = 'tunai';
    if v_change > v_cash_amt then raise exception 'Kelebihan bayar hanya bisa dikembalikan dari bagian tunai'; end if;
    v_paid     := v_total;
    v_received := v_sum;
    v_status   := 'selesai';
  else
    if p_method = 'tunai' then
      if coalesce(p_paid, 0) < v_total then raise exception 'Uang diterima kurang dari total'; end if;
      v_received := p_paid;
    else
      v_received := v_total;
    end if;
    v_paid   := v_total;
    v_pm     := p_method;
    v_main   := p_method;
    v_status := 'selesai';
  end if;

  if p_payments is not null then
    -- cara bayar utama = bagian terbesar; ditandai campuran bila lebih dari satu cara
    select x.method::public.pay_method, (select count(distinct e->>'method') > 1 from jsonb_array_elements(p_payments) e)
      into v_main, v_split
      from (select e->>'method' as method, sum((e->>'amount')::numeric) as amt from jsonb_array_elements(p_payments) e group by 1 order by 2 desc, 1 limit 1) x;
  end if;

  insert into public.sales (id, business_id, number, customer_id, subtotal, discount, service, tax, total, cost_total,
                            paid, received, method, status, due_date, note, cashier_id, pay_split)
  values (v_sale, p_business, v_number, p_customer, v_subtotal, v_disc, v_service, v_tax, v_total, v_cost,
          v_paid, v_received, v_main, v_status,
          case when p_method = 'tempo' then coalesce(p_due, v_today + 7) end,
          v_note, v_uid, v_split);

  insert into public.sale_items (sale_id, business_id, product_id, name, qty, price, cost, subtotal, note)
  select v_sale, p_business, (r->>'product_id')::uuid, r->>'name', (r->>'qty')::numeric,
         (r->>'price')::numeric, (r->>'cost')::numeric, (r->>'subtotal')::numeric, r->>'note'
  from jsonb_array_elements(v_rows) r;

  if p_payments is not null then
    for v_pay in
      select e->>'method' as method, sum((e->>'amount')::numeric) as amt
      from jsonb_array_elements(p_payments) e group by 1 order by 1
    loop
      -- kembalian dipotong dari bagian tunai, jadi yang tercatat adalah uang yang benar-benar tersisa
      v_line := case when v_pay.method = 'tunai' then v_pay.amt - v_change else v_pay.amt end;
      if v_line > 0 then
        insert into public.payments (business_id, sale_id, method, amount, created_by)
        values (p_business, v_sale, v_pay.method::public.pay_method, v_line, v_uid);
        v_account := case v_pay.method when 'transfer' then 'bank' when 'qris' then 'ewallet' else 'tunai' end;
        insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
        values (p_business, 'masuk', v_account, 'Penjualan', v_line, 'Nota ' || v_number, 'sale', v_sale, v_uid);
      end if;
    end loop;
  elsif v_paid > 0 then
    insert into public.payments (business_id, sale_id, method, amount, created_by)
    values (p_business, v_sale, v_pm, v_paid, v_uid);
    v_account := case v_pm when 'transfer' then 'bank' when 'qris' then 'ewallet' else 'tunai' end;
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (p_business, 'masuk', v_account, 'Penjualan', v_paid, 'Nota ' || v_number, 'sale', v_sale, v_uid);
  end if;

  return v_sale;
end $$;
revoke all on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) from public, anon;
grant execute on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) to authenticated;
