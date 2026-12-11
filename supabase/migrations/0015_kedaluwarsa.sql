-- 0015: Tanggal kedaluwarsa per batch. Bersifat pengingat: penjualan mengurangi batch yang paling cepat kedaluwarsa (FEFO).
-- Batal/retur tidak mengembalikan batch, jadi jumlah yang ditampilkan selalu dibatasi oleh stok barang yang sebenarnya.
create table public.stock_lots (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete cascade,
  qty         numeric(14,3) not null check (qty > 0 and qty <= 1000000000),
  qty_left    numeric(14,3) not null check (qty_left >= 0),
  expires_on  date not null,
  note        text check (note is null or length(note) <= 100),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index stock_lots_prod_idx on public.stock_lots (product_id, expires_on) where qty_left > 0;
create index stock_lots_biz_idx on public.stock_lots (business_id, expires_on) where qty_left > 0;
alter table public.stock_lots enable row level security;
create policy lots_select on public.stock_lots for select to authenticated using (public.is_member(business_id));
revoke all on public.stock_lots from public, anon, authenticated;
grant select on public.stock_lots to authenticated;

create function public.add_lot(p_product uuid, p_qty numeric, p_expires date, p_note text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_p public.products%rowtype; v_id uuid; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_p from public.products where id = p_product;
  if not found or v_uid is null or not public.has_role(v_p.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mencatat kedaluwarsa' using errcode = '42501';
  end if;
  if public.biz_access(v_p.business_id) = 'berakhir' then
    raise exception 'Masa langganan berakhir. Perpanjang di menu Lainnya, Langganan. Data Anda tetap aman dan masih bisa dilihat.';
  end if;
  if not v_p.track_stock then raise exception 'Barang ini tidak memakai stok'; end if;
  if p_qty is null or not public.num_ok(p_qty) or p_qty <= 0 or p_qty > 1000000000 or p_qty <> round(p_qty, 3) then raise exception 'Jumlah batch tidak valid'; end if;
  if p_expires is null or p_expires < current_date - 365 or p_expires > current_date + 3650 then raise exception 'Tanggal kedaluwarsa tidak masuk akal'; end if;
  if v_note is not null and length(v_note) > 100 then raise exception 'Catatan terlalu panjang (maksimal 100 huruf)'; end if;
  if (select count(*) from public.stock_lots l where l.product_id = p_product and l.qty_left > 0) >= 50 then
    raise exception 'Maksimal 50 batch aktif per barang';
  end if;
  insert into public.stock_lots (business_id, product_id, qty, qty_left, expires_on, note, created_by)
  values (v_p.business_id, p_product, p_qty, p_qty, p_expires, v_note, v_uid) returning id into v_id;
  return v_id;
end $$;

create function public.delete_lot(p_lot uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_l public.stock_lots%rowtype;
begin
  select * into v_l from public.stock_lots where id = p_lot for update;
  if not found or v_uid is null or not public.has_role(v_l.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Batch tidak ditemukan' using errcode = '42501';
  end if;
  delete from public.stock_lots where id = p_lot;
end $$;

-- Dipanggil dari create_sale: kurangi batch yang paling cepat kedaluwarsa. Tidak pernah gagal bila batch kurang.
create function public.consume_lots(p_product uuid, p_qty numeric) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_l record; v_left numeric := p_qty; v_take numeric;
begin
  for v_l in select id, qty_left from public.stock_lots where product_id = p_product and qty_left > 0 order by expires_on, created_at, id for update loop
    exit when v_left <= 0;
    v_take := least(v_l.qty_left, v_left);
    update public.stock_lots set qty_left = qty_left - v_take where id = v_l.id;
    v_left := v_left - v_take;
  end loop;
end $$;
revoke all on function public.consume_lots(uuid, numeric) from public, anon, authenticated;

-- Batch yang akan kedaluwarsa. Jumlah dibatasi stok barang agar tidak menampilkan barang yang sudah terjual.
create function public.expiring_lots(p_business uuid, p_days int default 14)
returns table (lot_id uuid, product_id uuid, product_name text, expires_on date, qty_left numeric, days_left int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if p_days is null or p_days < 0 or p_days > 365 then raise exception 'Rentang hari tidak valid'; end if;
  return query
    select l.id, p.id, p.name, l.expires_on, least(l.qty_left, greatest(p.stock, 0)), (l.expires_on - current_date)::int
    from public.stock_lots l join public.products p on p.id = l.product_id
    where l.business_id = p_business and l.qty_left > 0 and p.stock > 0 and l.expires_on <= current_date + p_days
    order by l.expires_on, p.name limit 100;
end $$;
revoke all on function public.add_lot(uuid, numeric, date, text), public.delete_lot(uuid), public.expiring_lots(uuid, int) from public, anon;
grant execute on function public.add_lot(uuid, numeric, date, text), public.delete_lot(uuid), public.expiring_lots(uuid, int) to authenticated;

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
      perform public.consume_lots(v_prod.id, v_qb);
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

revoke all on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) from public, anon;
grant execute on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) to authenticated;
