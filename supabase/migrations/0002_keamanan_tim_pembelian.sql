-- =====================================================================
-- 0002: pengerasan keamanan, tim (undangan + peran), pembelian & hutang
-- Jalankan SETELAH 0001_init.sql (SQL Editor > tempel > Run).
--
-- Ringkasan yang ditutup (hasil audit sudut pandang penyerang):
--  * NaN / Infinity pada angka lolos pemeriksaan "> 0" dan merusak stok/kas
--  * kasir bisa membaca harga modal dan laba
--  * kasir bisa menulis catatan kas langsung tanpa jejak audit
--  * kolom business_id bisa dipindah lewat UPDATE (kategori, pelanggan)
--  * teks tanpa batas panjang, keranjang tanpa batas baris, tabel tanpa batas jumlah
--  * permintaan create_sale yang sama dan bersamaan bisa saling menabrak
--  * diskon kasir tanpa batas
--  * tabel/fungsi baru di Supabase otomatis diberi hak akses default
-- =====================================================================

-- ===== Hak akses bawaan untuk objek BARU (Supabase memberi default luas) =====
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ===== Validasi angka: tolak NaN, Infinity, dan nilai tak masuk akal =====
create function public.num_ok(n numeric) returns boolean
language sql immutable parallel safe as $$
  select n is not null and n <> 'NaN'::numeric and n between -1000000000000 and 1000000000000;
$$;

alter table public.products
  add constraint products_num_ok check (public.num_ok(price) and public.num_ok(cost) and public.num_ok(stock) and public.num_ok(min_stock));
alter table public.sales
  add constraint sales_num_ok check (public.num_ok(subtotal) and public.num_ok(discount) and public.num_ok(total)
    and public.num_ok(cost_total) and public.num_ok(paid) and (received is null or public.num_ok(received)));
alter table public.sale_items
  add constraint sale_items_num_ok check (public.num_ok(qty) and public.num_ok(price) and public.num_ok(cost) and public.num_ok(subtotal));
alter table public.payments       add constraint payments_num_ok  check (public.num_ok(amount));
alter table public.cash_entries   add constraint cash_num_ok      check (public.num_ok(amount));
alter table public.stock_movements add constraint moves_num_ok    check (public.num_ok(qty) and public.num_ok(balance_after));
alter table public.cash_sessions  add constraint sessions_num_ok  check (public.num_ok(opening_cash)
    and (counted_cash is null or public.num_ok(counted_cash)) and (expected_cash is null or public.num_ok(expected_cash)));

-- ===== Batas panjang teks =====
alter table public.customers add constraint customers_len check (length(coalesce(phone, '')) <= 30 and length(coalesce(note, '')) <= 500);
alter table public.products  add constraint products_len  check (length(unit) between 1 and 20 and length(coalesce(barcode, '')) <= 64);
alter table public.cash_entries add constraint cash_len   check (length(category) <= 60 and length(coalesce(note, '')) <= 300);
alter table public.sales add constraint sales_len         check (length(coalesce(note, '')) <= 300 and length(coalesce(cancel_reason, '')) <= 300);
alter table public.stock_movements add constraint moves_len check (length(coalesce(note, '')) <= 300);
alter table public.cash_sessions add constraint sessions_len check (length(coalesce(note, '')) <= 300);
alter table public.businesses add constraint businesses_modules_len check (cardinality(modules) <= 20);

-- Satu usaha hanya punya satu pemilik
create unique index members_one_owner on public.members (business_id) where role = 'owner';

-- ===== Kolom baru =====
alter table public.businesses
  add column cashier_max_discount_pct numeric(5,2) not null default 20 check (cashier_max_discount_pct between 0 and 100),
  add column purchase_seq bigint not null default 0;

alter table public.cash_entries drop constraint cash_entries_source_check;
alter table public.cash_entries add constraint cash_entries_source_check
  check (source in ('manual','sale','receivable','cancel','purchase','payable'));

-- ===== Pencatat aktivitas (internal, TIDAK bisa dipanggil pengguna) =====
create function public.log_activity(p_business uuid, p_action text, p_detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.activity_log (business_id, user_id, action, detail)
  values (p_business, (select auth.uid()), p_action, coalesce(p_detail, '{}'::jsonb));
$$;

-- ===== Hak akses kolom: harga modal & laba hanya untuk pemilik/admin =====
revoke select on public.products from authenticated;
grant select (id, business_id, category_id, name, price, unit, track_stock, stock, min_stock, barcode, active, created_at)
  on public.products to authenticated;

revoke select on public.sales from authenticated;
grant select (id, business_id, number, customer_id, subtotal, discount, total, paid, received, method, status,
              due_date, note, cashier_id, cancel_reason, canceled_at, canceled_by, created_at)
  on public.sales to authenticated;

revoke select on public.sale_items from authenticated;
grant select (id, sale_id, business_id, product_id, name, qty, price, subtotal)
  on public.sale_items to authenticated;

-- Kolom yang boleh diubah dipersempit (mencegah memindahkan baris ke usaha lain)
revoke insert, update, delete on public.categories from authenticated;
grant insert (business_id, name) on public.categories to authenticated;
grant update (name) on public.categories to authenticated;
grant delete on public.categories to authenticated;

revoke insert, update, delete on public.customers from authenticated;
grant insert (business_id, name, phone, note) on public.customers to authenticated;
grant update (name, phone, note) on public.customers to authenticated;
grant delete on public.customers to authenticated;

revoke update on public.businesses from authenticated;
grant update (name, timezone, modules, allow_negative_stock, cashier_max_discount_pct) on public.businesses to authenticated;

-- Catatan kas manual hanya lewat record_cash (ada jejak audit)
revoke insert on public.cash_entries from authenticated;
drop policy cash_entries_insert on public.cash_entries;

-- Anggota hanya terlihat oleh diri sendiri dan pemilik/admin
drop policy members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (user_id = (select auth.uid()) or public.has_role(business_id, array['owner','admin']::public.member_role[]));

-- ===== Pelindung tabel: kategori satu usaha, batas jumlah baris =====
create function public.trg_products_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.category_id is not null and not exists (
       select 1 from public.categories c where c.id = new.category_id and c.business_id = new.business_id) then
    raise exception 'Kategori tidak ditemukan';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.products p where p.business_id = new.business_id) >= 5000 then
    raise exception 'Batas 5.000 produk per usaha tercapai';
  end if;
  return new;
end $$;
create trigger products_guard before insert or update of category_id on public.products
  for each row execute function public.trg_products_guard();

create function public.trg_limit_rows() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cnt bigint; v_max int := tg_argv[0]::int;
begin
  execute format('select count(*) from public.%I where business_id = $1', tg_table_name) into v_cnt using new.business_id;
  if v_cnt >= v_max then raise exception 'Batas % data tercapai', v_max; end if;
  return new;
end $$;
create trigger customers_limit  before insert on public.customers  for each row execute function public.trg_limit_rows(10000);
create trigger categories_limit before insert on public.categories for each row execute function public.trg_limit_rows(100);

-- Perubahan harga/modal/status produk dicatat
create function public.trg_products_audit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.price is distinct from new.price or old.cost is distinct from new.cost
     or old.active is distinct from new.active or old.name is distinct from new.name then
    perform public.log_activity(new.business_id, 'produk_diubah', jsonb_build_object(
      'produk', new.name,
      'harga', jsonb_build_array(old.price, new.price),
      'modal', jsonb_build_array(old.cost, new.cost),
      'aktif', jsonb_build_array(old.active, new.active)));
  end if;
  return new;
end $$;
create trigger products_audit after update of name, price, cost, active on public.products
  for each row execute function public.trg_products_audit();

-- =====================================================================
-- Biaya & laba: hanya pemilik/admin (lewat fungsi, bukan kolom)
-- =====================================================================
create function public.product_costs(p_business uuid) returns table (id uuid, cost numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.cost from public.products p
  where p.business_id = p_business and public.has_role(p_business, array['owner','admin']::public.member_role[]);
$$;

create function public.sale_costs(p_business uuid, p_from timestamptz, p_to timestamptz) returns table (number text, cost_total numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.number, s.cost_total from public.sales s
  where s.business_id = p_business and s.created_at >= p_from and s.created_at < p_to
    and public.has_role(p_business, array['owner','admin']::public.member_role[]);
$$;

create function public.export_items(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (name text, qty numeric, subtotal numeric, cost numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select si.name, si.qty, si.subtotal, si.cost
  from public.sales s join public.sale_items si on si.sale_id = s.id
  where s.business_id = p_business and s.status <> 'batal' and s.created_at >= p_from and s.created_at < p_to
    and public.has_role(p_business, array['owner','admin']::public.member_role[]);
$$;

-- Laporan ringkas: laba hanya terlihat oleh pemilik/admin (kasir mendapat 0)
create or replace function public.rpt_summary(p_business uuid, p_period text)
returns table (omzet numeric, laba numeric, trx bigint, prev_omzet numeric, piutang numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (select from_ts, to_ts from public.period_bounds(p_business, p_period))
  select
    coalesce(sum(s.total) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts), 0),
    case when public.has_role(p_business, array['owner','admin']::public.member_role[])
         then coalesce(sum(s.total - s.cost_total) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts), 0)
         else 0 end,
    count(*) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts),
    coalesce(sum(s.total) filter (where s.created_at >= b.from_ts - (b.to_ts - b.from_ts) and s.created_at < b.from_ts), 0),
    (select coalesce(sum(x.total - x.paid), 0) from public.sales x where x.business_id = p_business and x.status = 'tempo')
  from b
  left join public.sales s
    on s.business_id = p_business and s.status <> 'batal'
   and s.created_at >= b.from_ts - (b.to_ts - b.from_ts) and s.created_at < b.to_ts;
$$;

-- =====================================================================
-- Catat uang manual (menggantikan INSERT langsung ke cash_entries)
-- =====================================================================
create function public.record_cash(
  p_business uuid, p_kind public.cash_kind, p_account text, p_category text, p_amount numeric, p_note text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_role public.member_role;
  v_id   uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select m.role into v_role from public.members m where m.business_id = p_business and m.user_id = v_uid;
  if v_uid is null or v_role is null then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if p_account is null or p_account not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if length(btrim(coalesce(p_category, ''))) = 0 or length(p_category) > 60 then raise exception 'Kategori wajib diisi (maksimal 60 huruf)'; end if;
  if not public.num_ok(p_amount) or p_amount <= 0 then raise exception 'Jumlah uang harus lebih dari nol'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  if v_role = 'kasir' and p_kind = 'keluar' and coalesce(length(v_note), 0) < 3 then
    raise exception 'Tulis catatan untuk uang keluar';
  end if;

  insert into public.cash_entries (business_id, kind, account, category, amount, note, source, created_by)
  values (p_business, p_kind, p_account, btrim(p_category), p_amount, v_note, 'manual', v_uid)
  returning id into v_id;
  perform public.log_activity(p_business, 'kas_manual', jsonb_build_object(
    'jenis', p_kind, 'akun', p_account, 'kategori', btrim(p_category), 'jumlah', p_amount, 'catatan', v_note));
  return v_id;
end $$;

-- =====================================================================
-- Penjualan (versi diperkuat): angka valid, batas baris, diskon kasir,
-- kunci idempoten dengan advisory lock, pembulatan per baris
-- =====================================================================
create or replace function public.create_sale(
  p_business uuid, p_items jsonb, p_method public.pay_method,
  p_paid numeric default 0, p_customer uuid default null,
  p_discount numeric default 0, p_due date default null, p_note text default null,
  p_id uuid default null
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
  v_total    numeric;
  v_paid     numeric;
  v_received numeric;
  v_status   public.sale_status;
  v_pm       public.pay_method;
  v_account  text;
  v_note     text := nullif(btrim(coalesce(p_note, '')), '');
  v_today    date;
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
  if not public.num_ok(coalesce(p_discount, 0)) or coalesce(p_discount, 0) < 0 then raise exception 'Diskon tidak valid'; end if;
  if not public.num_ok(coalesce(p_paid, 0)) or coalesce(p_paid, 0) < 0 then raise exception 'Jumlah bayar tidak valid'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;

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

  for v_it in
    select (e->>'product_id')::uuid as pid, sum((e->>'qty')::numeric) as qty
    from jsonb_array_elements(p_items) e
    group by 1 order by 1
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
      'price', v_prod.price, 'cost', v_prod.cost, 'subtotal', v_line);
  end loop;

  v_disc  := least(coalesce(p_discount, 0), v_subtotal);
  v_total := v_subtotal - v_disc;

  if v_role = 'kasir' and v_disc > round(v_subtotal * v_biz.cashier_max_discount_pct / 100, 2) then
    raise exception 'Diskon kasir maksimal % persen dari subtotal', trim_scale(v_biz.cashier_max_discount_pct);
  end if;

  if p_method = 'tempo' then
    if p_customer is null then raise exception 'Pilih pelanggan untuk penjualan tempo'; end if;
    if p_due is not null and p_due < v_today then raise exception 'Jatuh tempo tidak boleh sebelum hari ini'; end if;
    v_paid     := least(greatest(coalesce(p_paid, 0), 0), v_total);
    v_received := v_paid;
    v_pm       := 'tunai';
    v_status   := (case when v_paid >= v_total then 'selesai' else 'tempo' end)::public.sale_status;
  else
    if p_method = 'tunai' then
      if coalesce(p_paid, 0) < v_total then raise exception 'Uang diterima kurang dari total'; end if;
      v_received := p_paid;
    else
      v_received := v_total;
    end if;
    v_paid   := v_total;
    v_pm     := p_method;
    v_status := 'selesai';
  end if;

  insert into public.sales (id, business_id, number, customer_id, subtotal, discount, total, cost_total,
                            paid, received, method, status, due_date, note, cashier_id)
  values (v_sale, p_business, v_number, p_customer, v_subtotal, v_disc, v_total, v_cost,
          v_paid, v_received, p_method, v_status,
          case when p_method = 'tempo' then coalesce(p_due, v_today + 7) end,
          v_note, v_uid);

  insert into public.sale_items (sale_id, business_id, product_id, name, qty, price, cost, subtotal)
  select v_sale, p_business, (r->>'product_id')::uuid, r->>'name', (r->>'qty')::numeric,
         (r->>'price')::numeric, (r->>'cost')::numeric, (r->>'subtotal')::numeric
  from jsonb_array_elements(v_rows) r;

  if v_paid > 0 then
    insert into public.payments (business_id, sale_id, method, amount, created_by)
    values (p_business, v_sale, v_pm, v_paid, v_uid);
    v_account := case v_pm when 'transfer' then 'bank' when 'qris' then 'ewallet' else 'tunai' end;
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (p_business, 'masuk', v_account, 'Penjualan', v_paid, 'Nota ' || v_number, 'sale', v_sale, v_uid);
  end if;

  return v_sale;
end $$;

-- =====================================================================
-- Fungsi lain yang diperkuat (validasi angka, panjang teks, jejak audit)
-- =====================================================================
create or replace function public.cancel_sale(p_sale uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_s       public.sales%rowtype;
  v_i       record;
  v_p       record;
  v_bal     numeric;
  v_account text;
  v_reason  text := btrim(coalesce(p_reason, ''));
begin
  select * into v_s from public.sales where id = p_sale for update;
  -- pesan sama untuk "tidak ada" dan "bukan milik Anda" agar tidak bisa dipakai menebak ID
  if not found or v_uid is null or not public.has_role(v_s.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Transaksi tidak ditemukan atau Anda tidak berhak membatalkannya' using errcode = '42501';
  end if;
  if v_s.status = 'batal' then raise exception 'Transaksi sudah dibatalkan'; end if;
  if length(v_reason) = 0 then raise exception 'Tulis alasan pembatalan'; end if;
  if length(v_reason) > 300 then raise exception 'Alasan terlalu panjang (maksimal 300 huruf)'; end if;

  for v_i in
    select si.product_id, sum(si.qty) as qty
    from public.sale_items si join public.products p on p.id = si.product_id
    where si.sale_id = p_sale and p.track_stock
    group by si.product_id order by si.product_id
  loop
    update public.products set stock = stock + v_i.qty where id = v_i.product_id returning stock into v_bal;
    insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
    values (v_s.business_id, v_i.product_id, 'batal', v_i.qty, v_bal, p_sale, 'Batal ' || v_s.number, v_uid);
  end loop;

  for v_p in select method, sum(amount) as amt from public.payments where sale_id = p_sale group by method loop
    v_account := case v_p.method when 'transfer' then 'bank' when 'qris' then 'ewallet' else 'tunai' end;
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (v_s.business_id, 'keluar', v_account, 'Pembatalan', v_p.amt, 'Batal ' || v_s.number, 'cancel', p_sale, v_uid);
  end loop;

  update public.sales
     set status = 'batal', cancel_reason = v_reason, canceled_at = now(), canceled_by = v_uid
   where id = p_sale;
  perform public.log_activity(v_s.business_id, 'transaksi_dibatalkan',
          jsonb_build_object('nomor', v_s.number, 'total', v_s.total, 'alasan', v_reason));
end $$;

create or replace function public.pay_receivable(
  p_sale uuid, p_amount numeric, p_method public.pay_method default 'tunai'
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_s       public.sales%rowtype;
  v_account text;
begin
  select * into v_s from public.sales where id = p_sale for update;
  if not found or v_uid is null or not public.is_member(v_s.business_id) then
    raise exception 'Transaksi tidak ditemukan' using errcode = '42501';
  end if;
  if v_s.status <> 'tempo' then raise exception 'Transaksi ini tidak punya tagihan'; end if;
  if p_method = 'tempo' then raise exception 'Pilih cara bayar: tunai, transfer, atau QRIS'; end if;
  if not public.num_ok(p_amount) or p_amount <= 0 then raise exception 'Jumlah bayar harus lebih dari nol'; end if;
  if round(p_amount, 2) <= 0 then raise exception 'Jumlah bayar terlalu kecil'; end if;
  if round(p_amount, 2) > v_s.total - v_s.paid then
    raise exception 'Jumlah melebihi sisa tagihan (%)', trim_scale(v_s.total - v_s.paid);
  end if;
  p_amount := round(p_amount, 2);

  insert into public.payments (business_id, sale_id, method, amount, created_by)
  values (v_s.business_id, p_sale, p_method, p_amount, v_uid);
  v_account := case p_method when 'transfer' then 'bank' when 'qris' then 'ewallet' else 'tunai' end;
  insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
  values (v_s.business_id, 'masuk', v_account, 'Pelunasan piutang', p_amount, 'Nota ' || v_s.number, 'receivable', p_sale, v_uid);

  update public.sales
     set paid = paid + p_amount,
         status = (case when paid + p_amount >= total then 'selesai' else 'tempo' end)::public.sale_status
   where id = p_sale;
end $$;

create or replace function public.adjust_stock(
  p_product uuid, p_kind public.move_kind, p_qty numeric, p_note text default null
) returns numeric
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_p     public.products%rowtype;
  v_allow boolean;
  v_delta numeric;
  v_new   numeric;
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_p from public.products where id = p_product for update;
  if not found or v_uid is null or not public.has_role(v_p.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengatur stok' using errcode = '42501';
  end if;
  if not v_p.track_stock then raise exception 'Barang ini tidak memakai stok'; end if;
  if p_kind not in ('masuk','keluar','penyesuaian') then raise exception 'Jenis perubahan stok tidak valid'; end if;
  if not public.num_ok(p_qty) or p_qty = 0 or (p_kind in ('masuk','keluar') and p_qty < 0) then
    raise exception 'Jumlah tidak valid';
  end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;

  v_delta := case p_kind when 'masuk' then p_qty when 'keluar' then -p_qty else p_qty end;
  v_new   := v_p.stock + v_delta;
  select b.allow_negative_stock into v_allow from public.businesses b where b.id = v_p.business_id;
  if v_new < 0 and not v_allow then
    raise exception 'Stok tidak bisa kurang dari nol (sisa %)', trim_scale(v_p.stock);
  end if;

  update public.products set stock = v_new where id = p_product;
  insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, note, created_by)
  values (v_p.business_id, p_product, p_kind, v_delta, v_new, v_note, v_uid);
  perform public.log_activity(v_p.business_id, 'stok_diatur', jsonb_build_object(
    'produk', v_p.name, 'jenis', p_kind, 'perubahan', v_delta, 'stok_baru', v_new, 'catatan', v_note));
  return v_new;
end $$;

create or replace function public.open_session(p_business uuid, p_opening numeric default 0) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if v_uid is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if not public.num_ok(coalesce(p_opening, 0)) or coalesce(p_opening, 0) < 0 then
    raise exception 'Modal awal tidak valid';
  end if;
  if exists (select 1 from public.cash_sessions s where s.business_id = p_business and s.closed_at is null) then
    raise exception 'Kasir sudah dibuka';
  end if;
  insert into public.cash_sessions (business_id, opened_by, opening_cash)
  values (p_business, v_uid, coalesce(p_opening, 0)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.close_session(p_business uuid, p_counted numeric, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_s    record;
  v_diff numeric;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  select * into v_s from public.current_session(p_business);
  if not found then raise exception 'Kasir belum dibuka'; end if;
  if not public.num_ok(p_counted) or p_counted < 0 then raise exception 'Isi uang yang dihitung'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Alasan terlalu panjang (maksimal 300 huruf)'; end if;
  v_diff := p_counted - v_s.expected_cash;
  if v_diff <> 0 and v_note is null then raise exception 'Tulis alasan selisih'; end if;
  update public.cash_sessions
     set closed_at = now(), closed_by = v_uid, counted_cash = p_counted,
         expected_cash = v_s.expected_cash, diff = v_diff, note = v_note
   where id = v_s.id;
  perform public.log_activity(p_business, 'kasir_ditutup',
          jsonb_build_object('seharusnya', v_s.expected_cash, 'dihitung', p_counted, 'selisih', v_diff));
  return jsonb_build_object('expected', v_s.expected_cash, 'counted', p_counted, 'diff', v_diff);
end $$;

-- =====================================================================
-- TIM: undangan (kode sekali pakai, disimpan sebagai hash), peran
-- Tabel ini tidak bisa diakses langsung: semuanya lewat fungsi di bawah.
-- =====================================================================
create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  role        public.member_role not null check (role in ('admin','kasir')),
  code_hash   bytea not null unique,
  label       text check (label is null or length(label) <= 60),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_by     uuid references auth.users(id) on delete set null,
  used_at     timestamptz,
  revoked_at  timestamptz
);
create index invites_biz_idx on public.invites (business_id, created_at desc);
create table public.invite_attempts (
  id      bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
create index invite_attempts_idx on public.invite_attempts (user_id, at desc);
alter table public.invites enable row level security;
alter table public.invite_attempts enable row level security;
revoke all on public.invites, public.invite_attempts from anon, authenticated;
revoke all on sequence public.invite_attempts_id_seq from anon, authenticated;

create function public.create_invite(p_business uuid, p_role public.member_role, p_label text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_my   public.member_role;
  v_raw  text;
  v_code text;
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
begin
  select m.role into v_my from public.members m where m.business_id = p_business and m.user_id = v_uid;
  if v_uid is null or v_my is null or v_my = 'kasir' then
    raise exception 'Hanya pemilik atau admin yang bisa mengundang' using errcode = '42501';
  end if;
  if p_role not in ('admin','kasir') then raise exception 'Peran undangan tidak valid'; end if;
  if p_role = 'admin' and v_my <> 'owner' then
    raise exception 'Hanya pemilik yang bisa mengundang admin' using errcode = '42501';
  end if;
  if v_label is not null and length(v_label) > 60 then raise exception 'Nama terlalu panjang (maksimal 60 huruf)'; end if;
  if (select count(*) from public.invites i where i.business_id = p_business
        and i.used_at is null and i.revoked_at is null and i.expires_at > now()) >= 20 then
    raise exception 'Terlalu banyak undangan yang belum dipakai. Batalkan sebagian dulu.';
  end if;
  if (select count(*) from public.members m where m.business_id = p_business) >= 50 then
    raise exception 'Batas 50 anggota tercapai';
  end if;

  v_raw  := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
  v_code := substr(v_raw, 1, 5) || '-' || substr(v_raw, 6, 5) || '-' || substr(v_raw, 11, 5) || '-' || substr(v_raw, 16, 5);
  insert into public.invites (business_id, role, code_hash, label, created_by, expires_at)
  values (p_business, p_role, sha256(convert_to(v_raw, 'UTF8')), v_label, v_uid, now() + interval '72 hours');
  perform public.log_activity(p_business, 'undangan_dibuat', jsonb_build_object('peran', p_role, 'untuk', v_label));
  return v_code;   -- satu-satunya saat kode terlihat; yang tersimpan hanya hash-nya
end $$;

create function public.list_invites(p_business uuid)
returns table (id uuid, role public.member_role, label text, created_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select i.id, i.role, i.label, i.created_at, i.expires_at
  from public.invites i
  where i.business_id = p_business and i.used_at is null and i.revoked_at is null and i.expires_at > now()
    and public.has_role(p_business, array['owner','admin']::public.member_role[])
  order by i.created_at desc;
$$;

create function public.revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_i public.invites%rowtype;
begin
  select * into v_i from public.invites where id = p_invite for update;
  if not found or auth.uid() is null or not public.has_role(v_i.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Undangan tidak ditemukan' using errcode = '42501';
  end if;
  if v_i.role = 'admin' and not public.has_role(v_i.business_id, array['owner']::public.member_role[]) then
    raise exception 'Hanya pemilik yang bisa membatalkan undangan admin' using errcode = '42501';
  end if;
  update public.invites set revoked_at = now() where id = p_invite and used_at is null and revoked_at is null;
  perform public.log_activity(v_i.business_id, 'undangan_dibatalkan', jsonb_build_object('peran', v_i.role, 'untuk', v_i.label));
end $$;

-- Kembalikan id usaha bila berhasil, null bila kode salah. Percobaan salah dibatasi (10 per jam).
create function public.accept_invite(p_code text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_norm text;
  v_i    public.invites%rowtype;
begin
  if v_uid is null then raise exception 'Silakan masuk dulu' using errcode = '28000'; end if;
  delete from public.invite_attempts where at < now() - interval '1 day';
  if (select count(*) from public.invite_attempts a where a.user_id = v_uid and a.at > now() - interval '1 hour') >= 10 then
    raise exception 'Terlalu banyak percobaan. Coba lagi dalam satu jam.' using errcode = '54000';
  end if;

  v_norm := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if length(v_norm) <> 20 then
    insert into public.invite_attempts (user_id) values (v_uid);
    return null;
  end if;

  select * into v_i from public.invites i
   where i.code_hash = sha256(convert_to(v_norm, 'UTF8'))
     and i.used_at is null and i.revoked_at is null and i.expires_at > now()
   for update;
  if not found then
    insert into public.invite_attempts (user_id) values (v_uid);
    return null;
  end if;

  if exists (select 1 from public.members m where m.business_id = v_i.business_id and m.user_id = v_uid) then
    raise exception 'Anda sudah menjadi anggota usaha ini';
  end if;
  if (select count(*) from public.members m where m.business_id = v_i.business_id) >= 50 then
    raise exception 'Usaha ini sudah mencapai batas anggota';
  end if;

  insert into public.members (business_id, user_id, role) values (v_i.business_id, v_uid, v_i.role);
  update public.invites set used_by = v_uid, used_at = now() where id = v_i.id;
  perform public.log_activity(v_i.business_id, 'anggota_bergabung', jsonb_build_object('peran', v_i.role, 'untuk', v_i.label));
  return v_i.business_id;
end $$;

create function public.list_members(p_business uuid)
returns table (user_id uuid, email text, role public.member_role, joined_at timestamptz, is_me boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.user_id, u.email::text, m.role, m.created_at, m.user_id = (select auth.uid())
  from public.members m join auth.users u on u.id = m.user_id
  where m.business_id = p_business and public.has_role(p_business, array['owner','admin']::public.member_role[])
  order by (m.role = 'owner') desc, (m.role = 'admin') desc, m.created_at;
$$;

create function public.set_member_role(p_business uuid, p_user uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t public.member_role;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner']::public.member_role[]) then
    raise exception 'Hanya pemilik yang bisa mengubah peran' using errcode = '42501';
  end if;
  if p_role not in ('admin','kasir') then raise exception 'Peran tidak valid'; end if;
  select m.role into v_t from public.members m where m.business_id = p_business and m.user_id = p_user for update;
  if not found then raise exception 'Anggota tidak ditemukan'; end if;
  if v_t = 'owner' then raise exception 'Peran pemilik tidak bisa diubah'; end if;
  update public.members set role = p_role where business_id = p_business and user_id = p_user;
  perform public.log_activity(p_business, 'peran_diubah', jsonb_build_object('user', p_user, 'dari', v_t, 'ke', p_role));
end $$;

create function public.remove_member(p_business uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_my public.member_role; v_t public.member_role;
begin
  select m.role into v_my from public.members m where m.business_id = p_business and m.user_id = auth.uid();
  if auth.uid() is null or v_my is null or v_my = 'kasir' then
    raise exception 'Anda tidak berhak mengeluarkan anggota' using errcode = '42501';
  end if;
  select m.role into v_t from public.members m where m.business_id = p_business and m.user_id = p_user for update;
  if not found then raise exception 'Anggota tidak ditemukan'; end if;
  if v_t = 'owner' then raise exception 'Pemilik tidak bisa dikeluarkan'; end if;
  if p_user = auth.uid() then raise exception 'Untuk keluar sendiri, pakai tombol Keluar dari usaha'; end if;
  if v_my = 'admin' and v_t <> 'kasir' then
    raise exception 'Admin hanya bisa mengeluarkan kasir' using errcode = '42501';
  end if;
  delete from public.members where business_id = p_business and user_id = p_user;
  perform public.log_activity(p_business, 'anggota_dikeluarkan', jsonb_build_object('user', p_user, 'peran', v_t));
end $$;

create function public.leave_business(p_business uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_r public.member_role;
begin
  select m.role into v_r from public.members m where m.business_id = p_business and m.user_id = auth.uid();
  if auth.uid() is null or v_r is null then raise exception 'Anda bukan anggota usaha ini' using errcode = '42501'; end if;
  if v_r = 'owner' then raise exception 'Pemilik tidak bisa keluar dari usahanya sendiri'; end if;
  delete from public.members where business_id = p_business and user_id = auth.uid();
  perform public.log_activity(p_business, 'anggota_keluar', jsonb_build_object('peran', v_r));
end $$;

create function public.list_activity(p_business uuid, p_limit int default 100)
returns table (id uuid, created_at timestamptz, email text, action text, detail jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.id, l.created_at, u.email::text, l.action, l.detail
  from public.activity_log l left join auth.users u on u.id = l.user_id
  where l.business_id = p_business and public.has_role(p_business, array['owner','admin']::public.member_role[])
  order by l.created_at desc, l.id
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;

-- =====================================================================
-- PEMBELIAN & HUTANG PEMASOK (hanya pemilik/admin)
-- =====================================================================
create table public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 100),
  phone       text check (phone is null or length(phone) <= 30),
  note        text check (note is null or length(note) <= 500),
  created_at  timestamptz not null default now()
);
create index suppliers_biz_idx on public.suppliers (business_id, name);

create table public.purchases (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  number      text not null,
  supplier_id uuid references public.suppliers(id) on delete restrict,
  total       numeric(14,2) not null check (public.num_ok(total) and total >= 0),
  paid        numeric(14,2) not null default 0 check (public.num_ok(paid) and paid >= 0),
  status      text not null check (status in ('lunas','hutang','batal')),
  due_date    date,
  note        text check (note is null or length(note) <= 300),
  cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 300),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (business_id, number)
);
create index purchases_biz_idx on public.purchases (business_id, created_at desc);
create index purchases_open_idx on public.purchases (business_id, status);

create table public.purchase_items (
  id          uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  name        text not null,
  qty         numeric(14,3) not null check (qty > 0 and public.num_ok(qty)),
  cost        numeric(14,2) not null check (cost >= 0 and public.num_ok(cost)),
  subtotal    numeric(14,2) not null
);
create index purchase_items_idx on public.purchase_items (purchase_id);

create table public.purchase_payments (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  account     text not null check (account in ('tunai','bank','ewallet')),
  amount      numeric(14,2) not null check (amount > 0 and public.num_ok(amount)),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index purchase_payments_idx on public.purchase_payments (purchase_id);

alter table public.suppliers         enable row level security;
alter table public.purchases         enable row level security;
alter table public.purchase_items    enable row level security;
alter table public.purchase_payments enable row level security;
revoke all on public.suppliers, public.purchases, public.purchase_items, public.purchase_payments from anon, authenticated;
grant select on public.suppliers, public.purchases, public.purchase_items, public.purchase_payments to authenticated;
grant insert (business_id, name, phone, note) on public.suppliers to authenticated;
grant update (name, phone, note) on public.suppliers to authenticated;
grant delete on public.suppliers to authenticated;

create policy suppliers_select on public.suppliers for select to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy suppliers_insert on public.suppliers for insert to authenticated
  with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy suppliers_update on public.suppliers for update to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy suppliers_delete on public.suppliers for delete to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy purchases_select on public.purchases for select to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy purchase_items_select on public.purchase_items for select to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy purchase_payments_select on public.purchase_payments for select to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));

create trigger suppliers_limit before insert on public.suppliers for each row execute function public.trg_limit_rows(2000);

-- p_items: [{"product_id": "...", "qty": 10, "cost": 1500}, ...]
create function public.create_purchase(
  p_business uuid, p_items jsonb, p_supplier uuid default null,
  p_paid numeric default 0, p_account text default 'tunai',
  p_due date default null, p_note text default null, p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid      uuid := auth.uid();
  v_biz      public.businesses%rowtype;
  v_id       uuid := coalesce(p_id, gen_random_uuid());
  v_existing uuid;
  v_number   text;
  v_it       record;
  v_prod     public.products%rowtype;
  v_total    numeric := 0;
  v_line     numeric;
  v_paid     numeric;
  v_status   text;
  v_note     text := nullif(btrim(coalesce(p_note, '')), '');
  v_today    date;
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mencatat pembelian' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Daftar barang masih kosong';
  end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'Maksimal 100 baris per pembelian'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where jsonb_typeof(e) <> 'object') then
    raise exception 'Isi daftar barang tidak valid';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct e->>'product_id') from jsonb_array_elements(p_items) e) then
    raise exception 'Ada barang yang muncul dua kali. Gabungkan jumlahnya.';
  end if;
  if not public.num_ok(coalesce(p_paid, 0)) or coalesce(p_paid, 0) < 0 then raise exception 'Jumlah bayar tidak valid'; end if;
  if coalesce(p_account, '') not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;

  if p_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_id::text, 1));
    select p.id into v_existing from public.purchases p where p.id = p_id and p.business_id = p_business;
    if found then return v_existing; end if;
  end if;

  if p_supplier is not null and not exists (
       select 1 from public.suppliers s where s.id = p_supplier and s.business_id = p_business) then
    raise exception 'Pemasok tidak ditemukan';
  end if;

  update public.businesses set purchase_seq = purchase_seq + 1 where id = p_business returning * into v_biz;
  v_number := 'PB-' || lpad(v_biz.purchase_seq::text, 6, '0');
  v_today  := (now() at time zone v_biz.timezone)::date;

  insert into public.purchases (id, business_id, number, supplier_id, total, paid, status, note, created_by)
  values (v_id, p_business, v_number, p_supplier, 0, 0, 'lunas', v_note, v_uid);

  for v_it in
    select (e->>'product_id')::uuid as pid, (e->>'qty')::numeric as qty, (e->>'cost')::numeric as cost
    from jsonb_array_elements(p_items) e order by 1
  loop
    if v_it.pid is null or not public.num_ok(v_it.qty) or v_it.qty <= 0 or v_it.qty > 1000000
       or not public.num_ok(v_it.cost) or v_it.cost < 0 then
      raise exception 'Jumlah atau harga beli tidak valid';
    end if;
    select * into v_prod from public.products p where p.id = v_it.pid and p.business_id = p_business for update;
    if not found then raise exception 'Barang tidak ditemukan'; end if;

    if v_prod.track_stock then
      update public.products set stock = stock + v_it.qty where id = v_prod.id;
      insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
      values (p_business, v_prod.id, 'masuk', v_it.qty, v_prod.stock + v_it.qty, v_id, 'Pembelian ' || v_number, v_uid);
    end if;
    update public.products set cost = round(v_it.cost, 2) where id = v_prod.id;   -- modal terakhir

    v_line  := round(v_it.qty * v_it.cost, 2);
    v_total := v_total + v_line;
    insert into public.purchase_items (purchase_id, business_id, product_id, name, qty, cost, subtotal)
    values (v_id, p_business, v_prod.id, v_prod.name, v_it.qty, round(v_it.cost, 2), v_line);
  end loop;

  v_paid := least(greatest(coalesce(p_paid, 0), 0), v_total);
  if v_paid < v_total and p_supplier is null then
    raise exception 'Pilih pemasok untuk pembelian yang belum lunas';
  end if;
  if p_due is not null and p_due < v_today then raise exception 'Jatuh tempo tidak boleh sebelum hari ini'; end if;
  v_status := case when v_paid >= v_total then 'lunas' else 'hutang' end;

  update public.purchases
     set total = v_total, paid = v_paid, status = v_status,
         due_date = case when v_status = 'hutang' then coalesce(p_due, v_today + 14) end
   where id = v_id;

  if v_paid > 0 then
    insert into public.purchase_payments (business_id, purchase_id, account, amount, created_by)
    values (p_business, v_id, p_account, v_paid, v_uid);
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (p_business, 'keluar', p_account, 'Pembelian stok', v_paid, 'Pembelian ' || v_number, 'purchase', v_id, v_uid);
  end if;
  perform public.log_activity(p_business, 'pembelian_dicatat', jsonb_build_object('nomor', v_number, 'total', v_total, 'dibayar', v_paid));
  return v_id;
end $$;

create function public.pay_payable(p_purchase uuid, p_amount numeric, p_account text default 'tunai') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_p public.purchases%rowtype;
begin
  select * into v_p from public.purchases where id = p_purchase for update;
  if not found or v_uid is null or not public.has_role(v_p.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pembelian tidak ditemukan' using errcode = '42501';
  end if;
  if v_p.status <> 'hutang' then raise exception 'Pembelian ini tidak punya hutang'; end if;
  if coalesce(p_account, '') not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if not public.num_ok(p_amount) or round(p_amount, 2) <= 0 then raise exception 'Jumlah bayar harus lebih dari nol'; end if;
  p_amount := round(p_amount, 2);
  if p_amount > v_p.total - v_p.paid then
    raise exception 'Jumlah melebihi sisa hutang (%)', trim_scale(v_p.total - v_p.paid);
  end if;

  insert into public.purchase_payments (business_id, purchase_id, account, amount, created_by)
  values (v_p.business_id, p_purchase, p_account, p_amount, v_uid);
  insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
  values (v_p.business_id, 'keluar', p_account, 'Bayar hutang pemasok', p_amount, 'Pembelian ' || v_p.number, 'payable', p_purchase, v_uid);
  update public.purchases
     set paid = paid + p_amount, status = case when paid + p_amount >= total then 'lunas' else 'hutang' end
   where id = p_purchase;
  perform public.log_activity(v_p.business_id, 'hutang_dibayar', jsonb_build_object('nomor', v_p.number, 'jumlah', p_amount));
end $$;

-- Hanya bila belum ada pembayaran; stok dikembalikan
create function public.cancel_purchase(p_purchase uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_p public.purchases%rowtype; v_i record; v_prod public.products%rowtype;
  v_allow boolean; v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into v_p from public.purchases where id = p_purchase for update;
  if not found or v_uid is null or not public.has_role(v_p.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pembelian tidak ditemukan' using errcode = '42501';
  end if;
  if v_p.status = 'batal' then raise exception 'Pembelian sudah dibatalkan'; end if;
  if v_p.paid > 0 then raise exception 'Pembelian yang sudah ada pembayarannya tidak bisa dibatalkan'; end if;
  if length(v_reason) = 0 then raise exception 'Tulis alasan pembatalan'; end if;
  if length(v_reason) > 300 then raise exception 'Alasan terlalu panjang (maksimal 300 huruf)'; end if;
  select b.allow_negative_stock into v_allow from public.businesses b where b.id = v_p.business_id;

  for v_i in
    select pi.product_id, sum(pi.qty) as qty from public.purchase_items pi
    where pi.purchase_id = p_purchase and pi.product_id is not null group by pi.product_id order by pi.product_id
  loop
    select * into v_prod from public.products p where p.id = v_i.product_id for update;
    if v_prod.track_stock then
      if v_prod.stock - v_i.qty < 0 and not v_allow then
        raise exception 'Stok % sudah terpakai, pembelian tidak bisa dibatalkan', v_prod.name;
      end if;
      update public.products set stock = stock - v_i.qty where id = v_prod.id;
      insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
      values (v_p.business_id, v_prod.id, 'keluar', -v_i.qty, v_prod.stock - v_i.qty, p_purchase, 'Batal ' || v_p.number, v_uid);
    end if;
  end loop;
  update public.purchases set status = 'batal', cancel_reason = v_reason where id = p_purchase;
  perform public.log_activity(v_p.business_id, 'pembelian_dibatalkan', jsonb_build_object('nomor', v_p.number, 'alasan', v_reason));
end $$;

-- =====================================================================
-- Hak eksekusi fungsi (ulang, karena ada fungsi baru)
-- =====================================================================
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;

-- Fungsi internal & pemicu: tidak boleh dipanggil pengguna
revoke execute on function public.log_activity(uuid, text, jsonb) from authenticated;
revoke execute on function public.trg_check_timezone()  from authenticated;
revoke execute on function public.trg_products_guard()  from authenticated;
revoke execute on function public.trg_limit_rows()      from authenticated;
revoke execute on function public.trg_products_audit()  from authenticated;
