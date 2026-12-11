-- 0011: Varian dan tambahan (pilihan per barang, mis. Ukuran L +3.000, Extra shot +5.000).
-- Pilihan menambah harga satuan; stok tetap dipotong dari barang induk; nama pilihan ikut tercetak di nota.
create table public.product_options (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 40),
  price_delta numeric(14,2) not null default 0 check (price_delta >= 0 and price_delta <= 100000000),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index product_options_unik on public.product_options (product_id, lower(btrim(name)));
create index product_options_biz_idx on public.product_options (business_id, product_id);
alter table public.product_options enable row level security;

create function public.trg_options_check() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.products p where p.id = new.product_id and p.business_id = new.business_id) then
    raise exception 'Barang tidak ditemukan di usaha ini';
  end if;
  if tg_op = 'UPDATE' and (new.business_id <> old.business_id or new.product_id <> old.product_id) then
    raise exception 'Pilihan tidak bisa dipindah ke barang lain';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.product_options o where o.product_id = new.product_id) >= 20 then
    raise exception 'Maksimal 20 pilihan per barang';
  end if;
  new.name := btrim(new.name);
  return new;
end $$;
revoke all on function public.trg_options_check() from public, anon, authenticated;
create trigger options_check before insert or update on public.product_options for each row execute function public.trg_options_check();
create trigger a_langganan_guard before insert on public.product_options for each row execute function public.trg_langganan_guard();

create policy options_select on public.product_options for select to authenticated using (public.is_member(business_id));
create policy options_insert on public.product_options for insert to authenticated
  with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy options_update on public.product_options for update to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(business_id, array['owner','admin']::public.member_role[]));
create policy options_delete on public.product_options for delete to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
revoke all on public.product_options from public, anon;
grant select, delete on public.product_options to authenticated;
grant insert (business_id, product_id, name, price_delta, active) on public.product_options to authenticated;
grant update (name, price_delta, active) on public.product_options to authenticated;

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
           (select coalesce(string_agg(distinct x, ',' order by x), '') from jsonb_array_elements_text(coalesce(e->'options', '[]'::jsonb)) x) as opts,
           sum((e->>'qty')::numeric) as qty
    from jsonb_array_elements(p_items) e
    group by 1, 2, 3 order by 1, 2, 3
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

    v_delta := 0; v_oname := null;
    if v_it.opts <> '' then
      select coalesce(sum(o.price_delta), 0), string_agg(o.name, ', ' order by o.name), count(*)::int into v_delta, v_oname, v_cnt
      from public.product_options o
      where o.id = any(string_to_array(v_it.opts, ',')::uuid[]) and o.product_id = v_prod.id and o.business_id = p_business and o.active;
      if v_cnt <> array_length(string_to_array(v_it.opts, ','), 1) then raise exception 'Pilihan tambahan tidak ditemukan atau sudah dinonaktifkan'; end if;
    end if;

    v_line     := round((v_prod.price + v_delta) * v_it.qty, 2);
    v_subtotal := v_subtotal + v_line;
    v_cost     := v_cost + round(v_prod.cost * v_it.qty, 2);
    v_rows := v_rows || jsonb_build_object(
      'product_id', v_prod.id, 'name', v_prod.name || coalesce(' (' || v_oname || ')', ''), 'qty', v_it.qty,
      'price', v_prod.price + v_delta, 'cost', v_prod.cost, 'subtotal', v_line, 'note', v_it.note);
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

revoke all on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) from public, anon;
grant execute on function public.create_sale(uuid, jsonb, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) to authenticated;

-- Pesanan terbuka ikut menyimpan pilihan per baris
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
    v_clean := v_clean || jsonb_build_object('product_id', v_it->>'product_id', 'qty', v_qty, 'note', v_note, 'options', v_opts);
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

revoke all on function public.save_open_bill(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.save_open_bill(uuid, uuid, text, jsonb) to authenticated;
