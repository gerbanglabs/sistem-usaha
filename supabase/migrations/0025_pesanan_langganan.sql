-- 0025: Pesanan langganan (faktur berulang). Daftar barang tetap per pelanggan yang dijadwalkan
-- mingguan/dua mingguan/bulanan. Nota dibuat lewat create_sale (tempo), tidak mengubah fungsi itu.
create table public.standing_orders (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses(id) on delete cascade,
  customer_id  uuid not null references public.customers(id) on delete cascade,
  label        text not null check (length(btrim(label)) between 1 and 60),
  items        jsonb not null,
  frequency    text not null check (frequency in ('mingguan','dua_mingguan','bulanan')),
  next_on      date not null,
  term_days    int  not null default 14 check (term_days between 0 and 90),
  note         text check (note is null or length(note) <= 200),
  active       boolean not null default true,
  last_run_on  date,
  last_sale_id uuid references public.sales(id) on delete set null,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index standing_orders_biz_idx on public.standing_orders (business_id, active, next_on);
create trigger a_langganan_guard before insert on public.standing_orders for each row execute function public.trg_langganan_guard();
alter table public.standing_orders enable row level security;
create policy standing_select on public.standing_orders for select to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
revoke all on public.standing_orders from public, anon, authenticated;
grant select on public.standing_orders to authenticated;

create function public.save_standing_order(
  p_business uuid, p_customer uuid, p_label text, p_items jsonb, p_frequency text, p_next_on date,
  p_term_days int default 14, p_note text default null, p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid := coalesce(p_id, gen_random_uuid());
  v_it  jsonb; v_prod public.products%rowtype; v_rows jsonb := '[]'::jsonb; v_qty numeric;
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
  v_today date; v_exist public.standing_orders%rowtype;
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengatur pesanan langganan' using errcode = '42501';
  end if;
  select (now() at time zone b.timezone)::date into v_today from public.businesses b where b.id = p_business;
  if v_label is null then raise exception 'Nama pesanan wajib diisi'; end if;
  if length(v_label) > 60 then raise exception 'Nama pesanan terlalu panjang (maksimal 60 huruf)'; end if;
  if v_note is not null and length(v_note) > 200 then raise exception 'Catatan terlalu panjang (maksimal 200 huruf)'; end if;
  if p_frequency is null or p_frequency not in ('mingguan','dua_mingguan','bulanan') then raise exception 'Jadwal tidak valid'; end if;
  if p_next_on is null then raise exception 'Tanggal berikutnya wajib diisi'; end if;
  if p_term_days is null or p_term_days not between 0 and 90 then raise exception 'Tempo harus 0 sampai 90 hari'; end if;
  if not exists (select 1 from public.customers c where c.id = p_customer and c.business_id = p_business) then
    raise exception 'Pelanggan tidak ditemukan';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Pesanan harus berisi 1 sampai 50 barang';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct e->>'product_id') from jsonb_array_elements(p_items) e) then
    raise exception 'Ada barang yang muncul dua kali. Gabungkan jumlahnya.';
  end if;
  for v_it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_it) <> 'object' then raise exception 'Data barang tidak valid'; end if;
    begin v_qty := (v_it->>'qty')::numeric; exception when others then raise exception 'Jumlah barang tidak valid'; end;
    if not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000 or v_qty <> round(v_qty, 3) then raise exception 'Jumlah barang tidak valid'; end if;
    select * into v_prod from public.products p where p.id = (v_it->>'product_id')::uuid and p.business_id = p_business and p.active and not p.bahan;
    if not found then raise exception 'Barang tidak ditemukan atau tidak dijual'; end if;
    v_rows := v_rows || jsonb_build_object('product_id', v_prod.id, 'name', v_prod.name, 'unit', v_prod.unit, 'qty', v_qty);
  end loop;

  select * into v_exist from public.standing_orders where id = v_id;
  if found then
    if v_exist.business_id <> p_business then raise exception 'Kunci sudah dipakai'; end if;
    update public.standing_orders set customer_id = p_customer, label = v_label, items = v_rows, frequency = p_frequency,
           next_on = p_next_on, term_days = p_term_days, note = v_note where id = v_id;
  else
    if (select count(*) from public.standing_orders s where s.business_id = p_business) >= 50 then
      raise exception 'Maksimal 50 pesanan langganan per usaha';
    end if;
    insert into public.standing_orders (id, business_id, customer_id, label, items, frequency, next_on, term_days, note, created_by)
    values (v_id, p_business, p_customer, v_label, v_rows, p_frequency, p_next_on, p_term_days, v_note, v_uid);
  end if;
  perform public.log_activity(p_business, 'langganan_pelanggan_diatur', jsonb_build_object('nama', v_label, 'jadwal', p_frequency));
  return v_id;
end $$;
revoke all on function public.save_standing_order(uuid, uuid, text, jsonb, text, date, int, text, uuid) from public, anon;
grant execute on function public.save_standing_order(uuid, uuid, text, jsonb, text, date, int, text, uuid) to authenticated;

create function public.set_standing_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_s public.standing_orders%rowtype;
begin
  select * into v_s from public.standing_orders where id = p_id for update;
  if not found or auth.uid() is null or not public.has_role(v_s.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pesanan langganan tidak ditemukan' using errcode = '42501';
  end if;
  update public.standing_orders set active = coalesce(p_active, true) where id = p_id;
end $$;
revoke all on function public.set_standing_active(uuid, boolean) from public, anon;
grant execute on function public.set_standing_active(uuid, boolean) to authenticated;

create function public.delete_standing_order(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_s public.standing_orders%rowtype;
begin
  select * into v_s from public.standing_orders where id = p_id for update;
  if not found or auth.uid() is null or not public.has_role(v_s.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pesanan langganan tidak ditemukan' using errcode = '42501';
  end if;
  delete from public.standing_orders where id = p_id;
  perform public.log_activity(v_s.business_id, 'langganan_pelanggan_dihapus', jsonb_build_object('nama', v_s.label));
end $$;
revoke all on function public.delete_standing_order(uuid) from public, anon;
grant execute on function public.delete_standing_order(uuid) to authenticated;

-- Buat nota tempo dari pesanan langganan, lalu majukan jadwal (dari tanggal terjadwal, bukan dari hari ini)
create function public.run_standing_order(p_id uuid, p_sale_id uuid default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_s public.standing_orders%rowtype;
  v_items jsonb; v_sale uuid := coalesce(p_sale_id, gen_random_uuid()); v_today date; v_next date;
begin
  select * into v_s from public.standing_orders where id = p_id for update;
  if not found or v_uid is null or not public.has_role(v_s.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pesanan langganan tidak ditemukan' using errcode = '42501';
  end if;
  if p_sale_id is not null and v_s.last_sale_id = p_sale_id then return p_sale_id; end if;
  if not v_s.active then raise exception 'Pesanan langganan ini sedang dijeda'; end if;
  select (now() at time zone b.timezone)::date into v_today from public.businesses b where b.id = v_s.business_id;
  select jsonb_agg(jsonb_build_object('product_id', e->>'product_id', 'qty', (e->>'qty')::numeric)) into v_items from jsonb_array_elements(v_s.items) e;
  v_sale := public.create_sale(v_s.business_id, v_items, 'tempo', 0, v_s.customer_id, 0, v_today + v_s.term_days,
                               left('Langganan: ' || v_s.label, 200), v_sale, null, null);
  v_next := v_s.next_on;
  loop
    v_next := case v_s.frequency when 'mingguan' then v_next + 7 when 'dua_mingguan' then v_next + 14 else (v_next + interval '1 month')::date end;
    exit when v_next > v_today;
  end loop;
  update public.standing_orders set next_on = v_next, last_run_on = v_today, last_sale_id = v_sale where id = p_id;
  perform public.log_activity(v_s.business_id, 'langganan_pelanggan_dijalankan', jsonb_build_object('nama', v_s.label, 'nota', v_sale));
  return v_sale;
end $$;
revoke all on function public.run_standing_order(uuid, uuid) from public, anon;
grant execute on function public.run_standing_order(uuid, uuid) to authenticated;
