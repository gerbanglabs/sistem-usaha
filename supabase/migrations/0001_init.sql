-- =====================================================================
-- Sistem Manajemen Usaha: skema awal (tahap MVP)
-- Jalankan di Supabase: SQL Editor > tempel seluruh file ini > Run
-- atau lewat CLI: supabase db push
--
-- Prinsip:
--  1. Semua data milik satu usaha (business_id) dan dipisah dengan RLS.
--  2. Perubahan penting (penjualan, stok, kas) HANYA lewat fungsi RPC
--     yang atomik, bukan tulis tabel langsung dari aplikasi.
--  3. Transaksi tidak dihapus; pembatalan dicatat sebagai pembalikan.
-- =====================================================================

-- ===== Tipe =====
create type public.biz_type     as enum ('retail','kuliner','jasa','rental','produksi','online');
create type public.member_role  as enum ('owner','admin','kasir');
create type public.pay_method   as enum ('tunai','transfer','qris','tempo');
create type public.sale_status  as enum ('selesai','tempo','batal');
create type public.cash_kind    as enum ('masuk','keluar');
create type public.move_kind    as enum ('masuk','keluar','penyesuaian','jual','batal');

-- ===== Tabel =====
create table public.businesses (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (length(btrim(name)) between 1 and 100),
  type                 public.biz_type not null default 'retail',
  timezone             text not null default 'Asia/Jakarta',
  modules              text[] not null default '{}',
  allow_negative_stock boolean not null default false,
  sale_seq             bigint not null default 0,
  created_by           uuid references auth.users(id) on delete set null,
  created_at           timestamptz not null default now()
);

create table public.members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        public.member_role not null,
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index members_user_idx on public.members (user_id);

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 60),
  created_at  timestamptz not null default now(),
  unique (business_id, name)
);

create table public.products (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name        text not null check (length(btrim(name)) between 1 and 120),
  price       numeric(14,2) not null check (price >= 0),
  cost        numeric(14,2) not null default 0 check (cost >= 0),
  unit        text not null default 'pcs',
  track_stock boolean not null default true,
  stock       numeric(14,3) not null default 0,
  min_stock   numeric(14,3) not null default 0 check (min_stock >= 0),
  barcode     text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index products_biz_idx on public.products (business_id, active, name);
create unique index products_barcode_uq on public.products (business_id, barcode) where barcode is not null;

create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 100),
  phone       text,
  note        text,
  created_at  timestamptz not null default now()
);
create index customers_biz_idx on public.customers (business_id, name);

create table public.sales (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  number      text not null,
  customer_id uuid references public.customers(id) on delete restrict, -- pelanggan yang punya riwayat/piutang tidak boleh terhapus
  subtotal    numeric(14,2) not null,
  discount    numeric(14,2) not null default 0,
  total       numeric(14,2) not null,
  cost_total  numeric(14,2) not null default 0,
  paid        numeric(14,2) not null default 0,
  received    numeric(14,2),
  method      public.pay_method not null,
  status      public.sale_status not null,
  due_date    date,
  note        text,
  cashier_id  uuid references auth.users(id) on delete set null,
  cancel_reason text,
  canceled_at   timestamptz,
  canceled_by   uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (business_id, number)
);
create index sales_biz_created_idx on public.sales (business_id, created_at desc);
create index sales_biz_status_idx  on public.sales (business_id, status);

create table public.sale_items (
  id          uuid primary key default gen_random_uuid(),
  sale_id     uuid not null references public.sales(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  name        text not null,
  qty         numeric(14,3) not null check (qty > 0),
  price       numeric(14,2) not null,
  cost        numeric(14,2) not null default 0,
  subtotal    numeric(14,2) not null
);
create index sale_items_sale_idx on public.sale_items (sale_id);
create index sale_items_prod_idx on public.sale_items (business_id, product_id);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id     uuid not null references public.sales(id) on delete cascade,
  method      public.pay_method not null check (method <> 'tempo'),
  amount      numeric(14,2) not null check (amount > 0),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index payments_sale_idx on public.payments (sale_id);

create table public.stock_movements (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id) on delete cascade,
  product_id    uuid not null references public.products(id) on delete cascade,
  kind          public.move_kind not null,
  qty           numeric(14,3) not null,          -- perubahan bertanda (+ masuk, - keluar)
  balance_after numeric(14,3) not null,
  ref_id        uuid,
  note          text,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index stock_movements_prod_idx on public.stock_movements (product_id, created_at desc);

create table public.cash_entries (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind        public.cash_kind not null,
  account     text not null default 'tunai' check (account in ('tunai','bank','ewallet')),
  category    text not null check (length(btrim(category)) > 0),
  amount      numeric(14,2) not null check (amount > 0),
  note        text,
  source      text not null default 'manual' check (source in ('manual','sale','receivable','cancel')),
  ref_id      uuid,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index cash_entries_biz_idx on public.cash_entries (business_id, created_at desc);

create table public.cash_sessions (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id) on delete cascade,
  opened_by     uuid references auth.users(id) on delete set null,
  opened_at     timestamptz not null default now(),
  opening_cash  numeric(14,2) not null default 0 check (opening_cash >= 0),
  closed_at     timestamptz,
  closed_by     uuid references auth.users(id) on delete set null,
  counted_cash  numeric(14,2),
  expected_cash numeric(14,2),
  diff          numeric(14,2),
  note          text
);
create unique index cash_sessions_one_open on public.cash_sessions (business_id) where closed_at is null;

create table public.activity_log (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,
  action      text not null,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index activity_log_biz_idx on public.activity_log (business_id, created_at desc);

-- Zona waktu harus valid
create function public.trg_check_timezone() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Zona waktu tidak valid: %', new.timezone;
  end if;
  return new;
end $$;
create trigger businesses_check_timezone before insert or update of timezone on public.businesses
  for each row execute function public.trg_check_timezone();

-- ===== Fungsi bantu keamanan =====
create function public.is_member(bid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.members m
    where m.business_id = bid and m.user_id = (select auth.uid())
  );
$$;

create function public.has_role(bid uuid, roles public.member_role[]) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.members m
    where m.business_id = bid and m.user_id = (select auth.uid()) and m.role = any(roles)
  );
$$;

-- ===== View stok menipis (mengikuti RLS pemanggil) =====
create view public.v_low_stock with (security_invoker = true) as
  select id, business_id, name, stock, min_stock, unit
  from public.products
  where active and track_stock and stock <= min_stock;

-- ===== Hak akses tabel =====
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;

grant select on public.businesses, public.members, public.categories, public.products,
  public.customers, public.sales, public.sale_items, public.payments, public.stock_movements,
  public.cash_entries, public.cash_sessions, public.activity_log, public.v_low_stock to authenticated;

grant update (name, timezone, modules, allow_negative_stock) on public.businesses to authenticated;
grant insert, update, delete on public.categories to authenticated;
-- kolom stock sengaja tidak bisa ditulis langsung: hanya lewat adjust_stock / create_sale
grant insert (business_id, category_id, name, price, cost, unit, track_stock, min_stock, barcode, active)
  on public.products to authenticated;
grant update (category_id, name, price, cost, unit, track_stock, min_stock, barcode, active)
  on public.products to authenticated;
grant insert, update, delete on public.customers to authenticated;
grant insert (business_id, kind, account, category, amount, note, created_by)
  on public.cash_entries to authenticated;

-- ===== RLS =====
alter table public.businesses      enable row level security;
alter table public.members         enable row level security;
alter table public.categories      enable row level security;
alter table public.products        enable row level security;
alter table public.customers       enable row level security;
alter table public.sales           enable row level security;
alter table public.sale_items      enable row level security;
alter table public.payments        enable row level security;
alter table public.stock_movements enable row level security;
alter table public.cash_entries    enable row level security;
alter table public.cash_sessions   enable row level security;
alter table public.activity_log    enable row level security;

create policy businesses_select on public.businesses for select to authenticated using (public.is_member(id));
create policy businesses_update on public.businesses for update to authenticated
  using (public.has_role(id, array['owner']::public.member_role[]))
  with check (public.has_role(id, array['owner']::public.member_role[]));

create policy members_select on public.members for select to authenticated using (public.is_member(business_id));

create policy categories_select on public.categories for select to authenticated using (public.is_member(business_id));
create policy categories_write  on public.categories for all to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));

create policy products_select on public.products for select to authenticated using (public.is_member(business_id));
create policy products_insert on public.products for insert to authenticated
  with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy products_update on public.products for update to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));

create policy customers_select on public.customers for select to authenticated using (public.is_member(business_id));
create policy customers_insert on public.customers for insert to authenticated with check (public.is_member(business_id));
create policy customers_update on public.customers for update to authenticated
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy customers_delete on public.customers for delete to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));

create policy sales_select           on public.sales           for select to authenticated using (public.is_member(business_id));
create policy sale_items_select      on public.sale_items      for select to authenticated using (public.is_member(business_id));
create policy payments_select        on public.payments        for select to authenticated using (public.is_member(business_id));
create policy stock_movements_select on public.stock_movements for select to authenticated using (public.is_member(business_id));
create policy cash_sessions_select   on public.cash_sessions   for select to authenticated using (public.is_member(business_id));

create policy cash_entries_select on public.cash_entries for select to authenticated using (public.is_member(business_id));
create policy cash_entries_insert on public.cash_entries for insert to authenticated
  with check (public.is_member(business_id) and created_by = (select auth.uid()));

create policy activity_log_select on public.activity_log for select to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));

-- =====================================================================
-- RPC: buat usaha
-- =====================================================================
create function public.create_business(
  p_name text, p_type public.biz_type default 'retail', p_timezone text default 'Asia/Jakarta'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_id   uuid;
  v_cats text[];
  v_mods text[];
  c      text;
begin
  if v_uid is null then raise exception 'Silakan masuk dulu' using errcode = '28000'; end if;
  if length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'Nama usaha wajib diisi'; end if;
  if (select count(*) from public.members where user_id = v_uid and role = 'owner') >= 5 then
    raise exception 'Satu akun maksimal memiliki 5 usaha';
  end if;

  v_cats := case p_type
    when 'kuliner' then array['Makanan','Minuman','Camilan']
    when 'jasa'    then array['Rambut','Perawatan','Warna']
    when 'rental'  then array['Umum']
    else array['Minuman','Makanan','Sembako'] end;
  v_mods := case p_type
    when 'retail'   then array['barcode','retur']
    when 'kuliner'  then array['meja','resep']
    when 'jasa'     then array['booking','komisi']
    when 'rental'   then array['sewa']
    when 'produksi' then array['produksi']
    else array[]::text[] end;

  insert into public.businesses (name, type, timezone, modules, created_by)
  values (btrim(p_name), p_type, p_timezone, v_mods, v_uid) returning id into v_id;
  insert into public.members (business_id, user_id, role) values (v_id, v_uid, 'owner');
  foreach c in array v_cats loop
    insert into public.categories (business_id, name) values (v_id, c);
  end loop;
  insert into public.activity_log (business_id, user_id, action, detail)
  values (v_id, v_uid, 'usaha_dibuat', jsonb_build_object('type', p_type));
  return v_id;
end $$;

-- =====================================================================
-- RPC: penjualan (atomik: stok, kas, piutang)
-- p_items: [{"product_id": "...", "qty": 2}, ...]
-- Harga dan modal DIAMBIL DARI DATABASE, bukan dari klien.
-- =====================================================================
create function public.create_sale(
  p_business uuid, p_items jsonb, p_method public.pay_method,
  p_paid numeric default 0, p_customer uuid default null,
  p_discount numeric default 0, p_due date default null, p_note text default null,
  p_id uuid default null   -- kunci idempoten dari klien: mengulang permintaan yang sama tidak membuat nota ganda
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid      uuid := auth.uid();
  v_biz      public.businesses%rowtype;
  v_sale     uuid := coalesce(p_id, gen_random_uuid());
  v_existing uuid;
  v_number   text;
  v_it       record;
  v_prod     public.products%rowtype;
  v_rows     jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_cost     numeric := 0;
  v_disc     numeric;
  v_total    numeric;
  v_paid     numeric;
  v_received numeric;
  v_status   public.sale_status;
  v_pm       public.pay_method;
  v_account  text;
begin
  if v_uid is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang masih kosong';
  end if;
  if coalesce(p_discount, 0) < 0 then raise exception 'Diskon tidak boleh negatif'; end if;

  -- Pengulangan permintaan yang sama (mis. sinyal putus setelah server menerima): kembalikan nota yang sudah ada
  if p_id is not null then
    select s.id into v_existing from public.sales s where s.id = p_id and s.business_id = p_business;
    if found then return v_existing; end if;
  end if;

  if p_customer is not null and not exists (
       select 1 from public.customers c where c.id = p_customer and c.business_id = p_business) then
    raise exception 'Pelanggan tidak ditemukan';
  end if;

  update public.businesses set sale_seq = sale_seq + 1 where id = p_business returning * into v_biz;
  v_number := 'NB-' || lpad(v_biz.sale_seq::text, 6, '0');

  for v_it in
    select (e->>'product_id')::uuid as pid, sum((e->>'qty')::numeric) as qty
    from jsonb_array_elements(p_items) e
    group by 1 order by 1
  loop
    if v_it.pid is null or v_it.qty is null or v_it.qty <= 0 then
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

    v_subtotal := v_subtotal + v_prod.price * v_it.qty;
    v_cost     := v_cost + v_prod.cost * v_it.qty;
    v_rows := v_rows || jsonb_build_object(
      'product_id', v_prod.id, 'name', v_prod.name, 'qty', v_it.qty,
      'price', v_prod.price, 'cost', v_prod.cost);
  end loop;

  v_disc  := least(coalesce(p_discount, 0), v_subtotal);
  v_total := v_subtotal - v_disc;

  if p_method = 'tempo' then
    if p_customer is null then raise exception 'Pilih pelanggan untuk penjualan tempo'; end if;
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
          case when p_method = 'tempo' then coalesce(p_due, (now() at time zone v_biz.timezone)::date + 7) end,
          nullif(btrim(coalesce(p_note, '')), ''), v_uid);

  insert into public.sale_items (sale_id, business_id, product_id, name, qty, price, cost, subtotal)
  select v_sale, p_business, (r->>'product_id')::uuid, r->>'name', (r->>'qty')::numeric,
         (r->>'price')::numeric, (r->>'cost')::numeric, (r->>'qty')::numeric * (r->>'price')::numeric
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
-- RPC: batalkan transaksi (pemilik / admin), stok dan kas dibalik
-- =====================================================================
create function public.cancel_sale(p_sale uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_s       public.sales%rowtype;
  v_i       record;
  v_p       record;
  v_bal     numeric;
  v_account text;
begin
  select * into v_s from public.sales where id = p_sale for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if v_uid is null or not public.has_role(v_s.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa membatalkan transaksi' using errcode = '42501';
  end if;
  if v_s.status = 'batal' then raise exception 'Transaksi sudah dibatalkan'; end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'Tulis alasan pembatalan'; end if;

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
     set status = 'batal', cancel_reason = btrim(p_reason), canceled_at = now(), canceled_by = v_uid
   where id = p_sale;
  insert into public.activity_log (business_id, user_id, action, detail)
  values (v_s.business_id, v_uid, 'transaksi_dibatalkan',
          jsonb_build_object('nomor', v_s.number, 'total', v_s.total, 'alasan', btrim(p_reason)));
end $$;

-- =====================================================================
-- RPC: bayar piutang (sebagian atau lunas)
-- =====================================================================
create function public.pay_receivable(
  p_sale uuid, p_amount numeric, p_method public.pay_method default 'tunai'
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_s       public.sales%rowtype;
  v_account text;
begin
  select * into v_s from public.sales where id = p_sale for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if v_uid is null or not public.is_member(v_s.business_id) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if v_s.status <> 'tempo' then raise exception 'Transaksi ini tidak punya tagihan'; end if;
  if p_method = 'tempo' then raise exception 'Pilih cara bayar: tunai, transfer, atau QRIS'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Jumlah bayar harus lebih dari nol'; end if;
  if p_amount > v_s.total - v_s.paid then
    raise exception 'Jumlah melebihi sisa tagihan (%)', trim_scale(v_s.total - v_s.paid);
  end if;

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

-- =====================================================================
-- RPC: atur stok (masuk / keluar / hitung ulang). Kembalikan stok baru.
-- masuk/keluar: p_qty positif. penyesuaian: p_qty = selisih bertanda.
-- =====================================================================
create function public.adjust_stock(
  p_product uuid, p_kind public.move_kind, p_qty numeric, p_note text default null
) returns numeric
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_p     public.products%rowtype;
  v_allow boolean;
  v_delta numeric;
  v_new   numeric;
begin
  select * into v_p from public.products where id = p_product for update;
  if not found then raise exception 'Barang tidak ditemukan'; end if;
  if v_uid is null or not public.has_role(v_p.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengatur stok' using errcode = '42501';
  end if;
  if not v_p.track_stock then raise exception 'Barang ini tidak memakai stok'; end if;
  if p_kind not in ('masuk','keluar','penyesuaian') then raise exception 'Jenis perubahan stok tidak valid'; end if;
  if p_qty is null or p_qty = 0 or (p_kind in ('masuk','keluar') and p_qty < 0) then
    raise exception 'Jumlah tidak valid';
  end if;

  v_delta := case p_kind when 'masuk' then p_qty when 'keluar' then -p_qty else p_qty end;
  v_new   := v_p.stock + v_delta;
  select b.allow_negative_stock into v_allow from public.businesses b where b.id = v_p.business_id;
  if v_new < 0 and not v_allow then
    raise exception 'Stok tidak bisa kurang dari nol (sisa %)', trim_scale(v_p.stock);
  end if;

  update public.products set stock = v_new where id = p_product;
  insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, note, created_by)
  values (v_p.business_id, p_product, p_kind, v_delta, v_new, nullif(btrim(coalesce(p_note, '')), ''), v_uid);
  return v_new;
end $$;

-- =====================================================================
-- RPC: sesi kasir (buka, lihat, tutup)
-- =====================================================================
create function public.open_session(p_business uuid, p_opening numeric default 0) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if v_uid is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if coalesce(p_opening, 0) < 0 then raise exception 'Modal awal tidak boleh negatif'; end if;
  if exists (select 1 from public.cash_sessions s where s.business_id = p_business and s.closed_at is null) then
    raise exception 'Kasir sudah dibuka';
  end if;
  insert into public.cash_sessions (business_id, opened_by, opening_cash)
  values (p_business, v_uid, coalesce(p_opening, 0)) returning id into v_id;
  return v_id;
end $$;

create function public.current_session(p_business uuid)
returns table (id uuid, opened_at timestamptz, opening_cash numeric, cash_in numeric, cash_out numeric, expected_cash numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.id, s.opened_at, s.opening_cash,
         coalesce(sum(e.amount) filter (where e.kind = 'masuk'), 0),
         coalesce(sum(e.amount) filter (where e.kind = 'keluar'), 0),
         s.opening_cash + coalesce(sum(e.amount) filter (where e.kind = 'masuk'), 0)
                        - coalesce(sum(e.amount) filter (where e.kind = 'keluar'), 0)
  from public.cash_sessions s
  left join public.cash_entries e
         on e.business_id = s.business_id and e.account = 'tunai' and e.created_at >= s.opened_at
  where public.is_member(p_business) and s.business_id = p_business and s.closed_at is null
  group by s.id, s.opened_at, s.opening_cash;
$$;

create function public.close_session(p_business uuid, p_counted numeric, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_s   record;
  v_diff numeric;
begin
  if v_uid is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  select * into v_s from public.current_session(p_business);
  if not found then raise exception 'Kasir belum dibuka'; end if;
  if p_counted is null or p_counted < 0 then raise exception 'Isi uang yang dihitung'; end if;
  v_diff := p_counted - v_s.expected_cash;
  if v_diff <> 0 and length(btrim(coalesce(p_note, ''))) = 0 then
    raise exception 'Tulis alasan selisih';
  end if;
  update public.cash_sessions
     set closed_at = now(), closed_by = v_uid, counted_cash = p_counted,
         expected_cash = v_s.expected_cash, diff = v_diff, note = nullif(btrim(coalesce(p_note, '')), '')
   where id = v_s.id;
  insert into public.activity_log (business_id, user_id, action, detail)
  values (p_business, v_uid, 'kasir_ditutup',
          jsonb_build_object('seharusnya', v_s.expected_cash, 'dihitung', p_counted, 'selisih', v_diff));
  return jsonb_build_object('expected', v_s.expected_cash, 'counted', p_counted, 'diff', v_diff);
end $$;

-- =====================================================================
-- Laporan. period: 'hari' (hari ini), 'minggu' (7 hari), 'bulan' (30 hari)
-- Batas waktu dihitung menurut zona waktu usaha.
-- =====================================================================
create function public.period_bounds(p_business uuid, p_period text)
returns table (from_ts timestamptz, to_ts timestamptz, bucket text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_tz text; v_today timestamp;
begin
  if auth.uid() is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  select b.timezone into v_tz from public.businesses b where b.id = p_business;
  v_today := date_trunc('day', now() at time zone v_tz);
  if p_period = 'hari' then
    return query select v_today at time zone v_tz, (v_today + interval '1 day') at time zone v_tz, 'hour'::text;
  elsif p_period = 'minggu' then
    return query select (v_today - interval '6 days') at time zone v_tz, (v_today + interval '1 day') at time zone v_tz, 'day'::text;
  elsif p_period = 'bulan' then
    return query select (v_today - interval '29 days') at time zone v_tz, (v_today + interval '1 day') at time zone v_tz, 'day'::text;
  else
    raise exception 'Periode tidak dikenal';
  end if;
end $$;

create function public.rpt_summary(p_business uuid, p_period text)
returns table (omzet numeric, laba numeric, trx bigint, prev_omzet numeric, piutang numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (select from_ts, to_ts from public.period_bounds(p_business, p_period))
  select
    coalesce(sum(s.total) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts), 0),
    coalesce(sum(s.total - s.cost_total) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts), 0),
    count(*) filter (where s.created_at >= b.from_ts and s.created_at < b.to_ts),
    coalesce(sum(s.total) filter (where s.created_at >= b.from_ts - (b.to_ts - b.from_ts) and s.created_at < b.from_ts), 0),
    (select coalesce(sum(x.total - x.paid), 0) from public.sales x where x.business_id = p_business and x.status = 'tempo')
  from b
  left join public.sales s
    on s.business_id = p_business and s.status <> 'batal'
   and s.created_at >= b.from_ts - (b.to_ts - b.from_ts) and s.created_at < b.to_ts;
$$;

create function public.rpt_series(p_business uuid, p_period text)
returns table (bucket timestamp, omzet numeric, trx bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (
    select from_ts, to_ts,
           case bucket when 'hour' then interval '1 hour' else interval '1 day' end as step
    from public.period_bounds(p_business, p_period)
  ), t as (select bz.timezone as tz from public.businesses bz where bz.id = p_business)
  select gs.t, coalesce(sum(s.total), 0), count(s.id)
  from b cross join t
  cross join lateral generate_series(b.from_ts at time zone t.tz,
                                     (b.to_ts at time zone t.tz) - interval '1 second', b.step) as gs(t)
  left join public.sales s
    on s.business_id = p_business and s.status <> 'batal'
   and (s.created_at at time zone t.tz) >= gs.t and (s.created_at at time zone t.tz) < gs.t + b.step
  group by gs.t order by gs.t;
$$;

create function public.rpt_top(p_business uuid, p_period text, p_limit int default 5)
returns table (item_name text, total_qty numeric, total_omzet numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (select from_ts, to_ts from public.period_bounds(p_business, p_period))
  select si.name, sum(si.qty), sum(si.subtotal)
  from b
  join public.sales s on s.business_id = p_business and s.status <> 'batal'
                     and s.created_at >= b.from_ts and s.created_at < b.to_ts
  join public.sale_items si on si.sale_id = s.id
  group by si.product_id, si.name
  order by sum(si.qty) desc, si.name
  limit least(greatest(coalesce(p_limit, 5), 1), 50);
$$;

create function public.rpt_cash_balance(p_business uuid)
returns table (account text, balance numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.account,
         coalesce(sum(case e.kind when 'masuk' then e.amount else -e.amount end), 0)
  from (values ('tunai'), ('bank'), ('ewallet')) as a(account)
  left join public.cash_entries e on e.business_id = p_business and e.account = a.account
  where public.is_member(p_business)
  group by a.account order by a.account desc;
$$;

create function public.rpt_cash_flow(p_business uuid, p_period text)
returns table (masuk numeric, keluar numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (select from_ts, to_ts from public.period_bounds(p_business, p_period))
  select coalesce(sum(e.amount) filter (where e.kind = 'masuk'), 0),
         coalesce(sum(e.amount) filter (where e.kind = 'keluar'), 0)
  from b left join public.cash_entries e
    on e.business_id = p_business and e.created_at >= b.from_ts and e.created_at < b.to_ts;
$$;

-- ===== Hak eksekusi fungsi =====
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;
