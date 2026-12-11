-- 0013: Harga bertingkat, satuan jual ganda, dan jumlah desimal (timbangan) untuk supplier/grosir.
-- Semua perubahan bersifat tambahan: barang tanpa tingkat harga dan tanpa satuan tambahan bekerja persis seperti sebelumnya.
create table public.price_tiers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete cascade,
  min_qty     numeric(14,3) not null check (min_qty > 0 and min_qty <= 1000000),
  price       numeric(14,2) not null check (price >= 0 and price <= 100000000000),
  created_at  timestamptz not null default now()
);
create unique index price_tiers_unik on public.price_tiers (product_id, min_qty);
create index price_tiers_biz_idx on public.price_tiers (business_id);

create table public.product_units (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 20),
  factor      numeric(14,3) not null check (factor > 0 and factor <= 1000000),
  price       numeric(14,2) not null check (price >= 0 and price <= 100000000000),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index product_units_unik on public.product_units (product_id, lower(btrim(name)));
create index product_units_biz_idx on public.product_units (business_id);

create function public.trg_harga_check() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n int;
begin
  if not exists (select 1 from public.products p where p.id = new.product_id and p.business_id = new.business_id and not p.bahan) then
    raise exception 'Barang tidak ditemukan di usaha ini';
  end if;
  if tg_op = 'UPDATE' and (new.business_id <> old.business_id or new.product_id <> old.product_id) then
    raise exception 'Tidak bisa dipindah ke barang lain';
  end if;
  if tg_op = 'INSERT' then
    if tg_table_name = 'price_tiers' then
      select count(*) into v_n from public.price_tiers where product_id = new.product_id;
      if v_n >= 10 then raise exception 'Maksimal 10 tingkat harga per barang'; end if;
    else
      select count(*) into v_n from public.product_units where product_id = new.product_id;
      if v_n >= 5 then raise exception 'Maksimal 5 satuan tambahan per barang'; end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.trg_harga_check() from public, anon, authenticated;
create trigger harga_check before insert or update on public.price_tiers for each row execute function public.trg_harga_check();
create trigger harga_check before insert or update on public.product_units for each row execute function public.trg_harga_check();
create trigger a_langganan_guard before insert on public.price_tiers for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.product_units for each row execute function public.trg_langganan_guard();

alter table public.price_tiers enable row level security;
alter table public.product_units enable row level security;
create policy tiers_select on public.price_tiers for select to authenticated using (public.is_member(business_id));
create policy tiers_insert on public.price_tiers for insert to authenticated with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy tiers_update on public.price_tiers for update to authenticated using (public.has_role(business_id, array['owner','admin']::public.member_role[])) with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy tiers_delete on public.price_tiers for delete to authenticated using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy units_select on public.product_units for select to authenticated using (public.is_member(business_id));
create policy units_insert on public.product_units for insert to authenticated with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy units_update on public.product_units for update to authenticated using (public.has_role(business_id, array['owner','admin']::public.member_role[])) with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy units_delete on public.product_units for delete to authenticated using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
revoke all on public.price_tiers, public.product_units from public, anon;
grant select, delete on public.price_tiers, public.product_units to authenticated;
grant insert (business_id, product_id, min_qty, price) on public.price_tiers to authenticated;
grant update (min_qty, price) on public.price_tiers to authenticated;
grant insert (business_id, product_id, name, factor, price, active) on public.product_units to authenticated;
grant update (name, price, active) on public.product_units to authenticated;   -- faktor tidak bisa diubah setelah dibuat

-- Pengali stok per baris nota (1 = satuan dasar). Dipakai batal dan retur untuk mengembalikan stok dengan benar.
alter table public.sale_items add column stock_factor numeric(14,3) not null default 1 check (stock_factor > 0);
grant select (stock_factor) on public.sale_items to authenticated;

create or replace function public.create_sale(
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
  v_delta    numeric;
  v_oname    text;
  v_cnt      int;
  v_ing      record;
  v_rn       int;
  v_rcost    numeric;
  v_ucost    numeric;
  v_need     numeric;
  v_ibal     numeric;
  v_unit     public.product_units%rowtype;
  v_uname    text;
  v_factor   numeric;
  v_qb       numeric;
  v_uprice   numeric;
  v_tot      numeric;
  v_tp       numeric;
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
  if exists (select 1 from jsonb_array_elements(p_items) e where e->'options' is not null and (jsonb_typeof(e->'options') <> 'array' or jsonb_array_length(e->'options') > 10)) then
    raise exception 'Pilihan tambahan tidak valid (maksimal 10 per barang)';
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
    select (e->>'product_id')::uuid as pid, nullif(btrim(coalesce(e->>'note', '')), '') as note,
           nullif(btrim(coalesce(e->>'unit_id', '')), '') as uid,
           (select coalesce(string_agg(distinct x, ',' order by x), '') from jsonb_array_elements_text(coalesce(e->'options', '[]'::jsonb)) x) as opts,
           sum((e->>'qty')::numeric) as qty
    from jsonb_array_elements(p_items) e
    group by 1, 2, 3, 4 order by 1, 2, 3, 4
  loop
    if v_it.pid is null or not public.num_ok(v_it.qty) or v_it.qty <= 0 or v_it.qty > 1000000 then
      raise exception 'Jumlah barang tidak valid';
    end if;
    select * into v_prod from public.products p
      where p.id = v_it.pid and p.business_id = p_business and p.active for update;
    if not found then raise exception 'Barang tidak ditemukan atau sudah dinonaktifkan'; end if;
    if v_prod.bahan then raise exception 'Bahan baku tidak untuk dijual'; end if;
    if v_it.qty <> round(v_it.qty, 3) then raise exception 'Jumlah maksimal 3 angka di belakang koma'; end if;

    -- Satuan jual (mis. dus, ikat): stok dipotong dalam satuan dasar
    v_factor := 1; v_uprice := null; v_uname := null;
    if v_it.uid is not null then
      begin
        select * into v_unit from public.product_units u
          where u.id = v_it.uid::uuid and u.product_id = v_prod.id and u.business_id = p_business and u.active;
      exception when invalid_text_representation then raise exception 'Satuan jual tidak valid';
      end;
      if not found then raise exception 'Satuan jual tidak ditemukan atau sudah dinonaktifkan'; end if;
      v_factor := v_unit.factor; v_uprice := v_unit.price; v_uname := v_unit.name;
    end if;
    v_qb := v_it.qty * v_factor;

    if v_prod.track_stock then
      if v_prod.stock < v_qb and not v_biz.allow_negative_stock then
        raise exception 'Stok % tidak cukup (sisa %)', v_prod.name, trim_scale(v_prod.stock);
      end if;
      update public.products set stock = stock - v_qb where id = v_prod.id;
      insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, created_by)
      values (p_business, v_prod.id, 'jual', -v_qb, v_prod.stock - v_qb, v_sale, v_uid);
    end if;

    -- Resep: bahan dipotong sesuai takaran, dan modal barang dihitung dari bahan
    select count(*)::int, coalesce(sum(i.cost * r.qty), 0) into v_rn, v_rcost
      from public.recipe_items r join public.products i on i.id = r.ingredient_id where r.product_id = v_prod.id;
    if v_rn > 0 and v_uname is not null then raise exception 'Barang beresep tidak bisa dijual per satuan lain'; end if;
    v_ucost := case when v_rn > 0 then round(v_rcost, 2) else v_prod.cost end;
    if v_rn > 0 then
      for v_ing in
        select i.id, i.name, i.stock, r.qty as rq
        from public.recipe_items r join public.products i on i.id = r.ingredient_id
        where r.product_id = v_prod.id order by i.id
        for share of r for update of i
      loop
        v_need := v_ing.rq * v_it.qty;
        if v_ing.stock < v_need and not v_biz.allow_negative_stock then
          raise exception 'Stok bahan % tidak cukup untuk % (sisa %)', v_ing.name, v_prod.name, trim_scale(v_ing.stock);
        end if;
        update public.products set stock = stock - v_need where id = v_ing.id returning stock into v_ibal;
        insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
        values (p_business, v_ing.id, 'jual', -v_need, v_ibal, v_sale, 'Bahan ' || v_prod.name, v_uid);
      end loop;
    end if;

    v_delta := 0; v_oname := null;
    if v_it.opts <> '' then
      select coalesce(sum(o.price_delta), 0), string_agg(o.name, ', ' order by o.name), count(*)::int into v_delta, v_oname, v_cnt
      from public.product_options o
      where o.id = any(string_to_array(v_it.opts, ',')::uuid[]) and o.product_id = v_prod.id and o.business_id = p_business and o.active;
      if v_cnt <> array_length(string_to_array(v_it.opts, ','), 1) then raise exception 'Pilihan tambahan tidak ditemukan atau sudah dinonaktifkan'; end if;
    end if;

    -- Harga bertingkat: berlaku untuk satuan dasar, dihitung dari jumlah barang itu di seluruh keranjang
    if v_uprice is null then
      select coalesce(sum((e->>'qty')::numeric), 0) into v_tot from jsonb_array_elements(p_items) e
        where (e->>'product_id')::uuid = v_prod.id and nullif(btrim(coalesce(e->>'unit_id', '')), '') is null;
      select t.price into v_tp from public.price_tiers t where t.product_id = v_prod.id and t.min_qty <= v_tot order by t.min_qty desc limit 1;
      v_uprice := coalesce(v_tp, v_prod.price);
    end if;
    v_ucost := v_ucost * v_factor;

    v_line     := round((v_uprice + v_delta) * v_it.qty, 2);
    v_subtotal := v_subtotal + v_line;
    v_cost     := v_cost + round(v_ucost * v_it.qty, 2);
    v_rows := v_rows || jsonb_build_object(
      'product_id', v_prod.id, 'name', v_prod.name || coalesce(' / ' || v_uname, '') || coalesce(' (' || v_oname || ')', ''), 'qty', v_it.qty,
      'price', v_uprice + v_delta, 'stock_factor', v_factor, 'cost', v_ucost, 'subtotal', v_line, 'note', v_it.note);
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

  insert into public.sale_items (sale_id, business_id, product_id, name, qty, price, cost, subtotal, note, stock_factor)
  select v_sale, p_business, (r->>'product_id')::uuid, r->>'name', (r->>'qty')::numeric,
         (r->>'price')::numeric, (r->>'cost')::numeric, (r->>'subtotal')::numeric, r->>'note', (r->>'stock_factor')::numeric
  from jsonb_array_elements(v_rows) r;

  -- catat takaran bahan per baris nota (dipakai untuk membatalkan / retur)
  insert into public.sale_item_ingredients (sale_item_id, sale_id, business_id, ingredient_id, qty_per_unit)
  select si.id, si.sale_id, si.business_id, r.ingredient_id, r.qty
  from public.sale_items si join public.recipe_items r on r.product_id = si.product_id
  where si.sale_id = v_sale;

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
  v_g       record;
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
    select si.product_id, sum(si.qty * si.stock_factor) as qty
    from public.sale_items si join public.products p on p.id = si.product_id
    where si.sale_id = p_sale and p.track_stock
    group by si.product_id order by si.product_id
  loop
    update public.products set stock = stock + v_i.qty where id = v_i.product_id returning stock into v_bal;
    insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
    values (v_s.business_id, v_i.product_id, 'batal', v_i.qty, v_bal, p_sale, 'Batal ' || v_s.number, v_uid);
  end loop;

  for v_g in
    select sii.ingredient_id, sum(sii.qty_per_unit * si.qty) as qty
    from public.sale_item_ingredients sii join public.sale_items si on si.id = sii.sale_item_id
    where sii.sale_id = p_sale group by sii.ingredient_id order by sii.ingredient_id
  loop
    update public.products set stock = stock + v_g.qty where id = v_g.ingredient_id returning stock into v_bal;
    insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
    values (v_s.business_id, v_g.ingredient_id, 'batal', v_g.qty, v_bal, p_sale, 'Batal ' || v_s.number, v_uid);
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
  v_ig       record;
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

    for v_ig in select ingredient_id, qty_per_unit from public.sale_item_ingredients where sale_item_id = v_si.id order by ingredient_id loop
      update public.products set stock = stock + v_ig.qty_per_unit * v_qty where id = v_ig.ingredient_id returning stock into v_bal;
      insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
      values (v_s.business_id, v_ig.ingredient_id, 'batal', v_ig.qty_per_unit * v_qty, v_bal, p_sale, 'Retur ' || v_s.number, v_uid);
    end loop;

    if v_new_qty = 0 then delete from public.sale_items where id = v_si.id;
    else update public.sale_items set qty = v_new_qty, subtotal = v_new_sub where id = v_si.id; end if;

    if v_si.product_id is not null then
      select p.track_stock into v_track from public.products p where p.id = v_si.product_id;
      if coalesce(v_track, false) then
        update public.products set stock = stock + v_qty * v_si.stock_factor where id = v_si.product_id returning stock into v_bal;
        insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
        values (v_s.business_id, v_si.product_id, 'batal', v_qty * v_si.stock_factor, v_bal, p_sale, 'Retur ' || v_s.number, v_uid);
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

create or replace function public.save_open_bill(p_business uuid, p_id uuid, p_label text, p_items jsonb)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_label text := btrim(coalesce(p_label, ''));
  v_id    uuid := coalesce(p_id, gen_random_uuid());
  v_it    jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_qty   numeric;
  v_opts  jsonb;
  v_n     int;
  v_unit  text;
  v_note  text;
  v_cur   public.open_bills%rowtype;
begin
  if v_uid is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if public.biz_access(p_business) = 'berakhir' then
    raise exception 'Masa langganan berakhir. Perpanjang di menu Lainnya, Langganan. Data Anda tetap aman dan masih bisa dilihat.';
  end if;
  if length(v_label) < 1 or length(v_label) > 60 then raise exception 'Isi nama meja atau pesanan (maksimal 60 huruf)'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Pesanan masih kosong'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'Pesanan maksimal 200 baris'; end if;

  for v_it in select e from jsonb_array_elements(p_items) e loop
    if jsonb_typeof(v_it) <> 'object' then raise exception 'Isi pesanan tidak valid'; end if;
    begin v_qty := (v_it->>'qty')::numeric; exception when others then raise exception 'Jumlah barang tidak valid'; end;
    if v_qty is null or not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000 then raise exception 'Jumlah barang tidak valid'; end if;
    v_note := nullif(btrim(coalesce(v_it->>'note', '')), '');
    if length(coalesce(v_note, '')) > 100 then raise exception 'Catatan barang terlalu panjang (maksimal 100 huruf)'; end if;
    begin
      if not exists (select 1 from public.products p where p.id = (v_it->>'product_id')::uuid and p.business_id = p_business and p.active) then
        raise exception 'Barang tidak ditemukan atau sudah dinonaktifkan';
      end if;
    exception when invalid_text_representation then raise exception 'Barang tidak valid';
    end;
    v_opts := coalesce(v_it->'options', '[]'::jsonb);
    if jsonb_typeof(v_opts) <> 'array' or jsonb_array_length(v_opts) > 10 then raise exception 'Pilihan tambahan tidak valid'; end if;
    if jsonb_array_length(v_opts) > 0 then
      begin
        select count(*)::int into v_n from public.product_options o
          where o.id in (select jsonb_array_elements_text(v_opts)::uuid) and o.product_id = (v_it->>'product_id')::uuid and o.business_id = p_business and o.active;
      exception when invalid_text_representation then raise exception 'Pilihan tambahan tidak valid';
      end;
      if v_n <> (select count(distinct x) from jsonb_array_elements_text(v_opts) x) then raise exception 'Pilihan tambahan tidak ditemukan atau sudah dinonaktifkan'; end if;
    end if;
    if v_qty <> round(v_qty, 3) then raise exception 'Jumlah maksimal 3 angka di belakang koma'; end if;
    v_unit := nullif(btrim(coalesce(v_it->>'unit_id', '')), '');
    if v_unit is not null then
      begin
        if not exists (select 1 from public.product_units u where u.id = v_unit::uuid and u.product_id = (v_it->>'product_id')::uuid and u.business_id = p_business and u.active) then
          raise exception 'Satuan jual tidak ditemukan atau sudah dinonaktifkan';
        end if;
      exception when invalid_text_representation then raise exception 'Satuan jual tidak valid';
      end;
    end if;
    v_clean := v_clean || jsonb_build_object('product_id', v_it->>'product_id', 'qty', v_qty, 'note', v_note, 'options', v_opts, 'unit_id', v_unit);
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('bill:' || p_business::text, 0));
  select * into v_cur from public.open_bills where id = v_id for update;
  if found then
    if v_cur.business_id <> p_business then raise exception 'Pesanan tidak ditemukan' using errcode = '42501'; end if;
    if v_cur.status <> 'buka' then raise exception 'Pesanan ini sudah ditutup'; end if;
    begin
      update public.open_bills set label = v_label, items = v_clean, updated_at = now() where id = v_id;
    exception when unique_violation then raise exception 'Sudah ada pesanan terbuka dengan nama "%"', v_label;
    end;
  else
    if (select count(*) from public.open_bills where business_id = p_business and status = 'buka') >= 100 then
      raise exception 'Terlalu banyak pesanan terbuka (maksimal 100). Selesaikan atau batalkan sebagian.';
    end if;
    begin
      insert into public.open_bills (id, business_id, label, items, created_by) values (v_id, p_business, v_label, v_clean, v_uid);
    exception when unique_violation then raise exception 'Sudah ada pesanan terbuka dengan nama "%"', v_label;
    end;
  end if;
  return v_id;
end $$;

revoke all on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) from public, anon;
grant execute on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) to authenticated;
revoke all on function public.cancel_sale(uuid, text) from public, anon;
grant execute on function public.cancel_sale(uuid, text) to authenticated;
revoke all on function public.save_open_bill(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.save_open_bill(uuid, uuid, text, jsonb) to authenticated;
