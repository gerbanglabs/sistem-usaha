-- 0021: Pesanan ke pemasok (PO). Draf belanja yang belum mengubah stok atau kas.
-- Saat barang datang, receive_po memanggil create_purchase (stok, modal, hutang/kas dihitung di sana).
create table public.purchase_orders (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  number      text not null,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  items       jsonb not null,
  est_total   numeric(14,2) not null default 0,
  expected_on date,
  note        text check (note is null or length(note) <= 300),
  status      text not null default 'buka' check (status in ('buka','diterima','batal')),
  purchase_id uuid references public.purchases(id) on delete set null,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz
);
create unique index purchase_orders_number_unik on public.purchase_orders (business_id, number);
create index purchase_orders_biz_idx on public.purchase_orders (business_id, status, created_at desc);
create trigger a_langganan_guard before insert on public.purchase_orders for each row execute function public.trg_langganan_guard();
alter table public.purchase_orders enable row level security;
create policy po_select on public.purchase_orders for select to authenticated using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
revoke all on public.purchase_orders from public, anon, authenticated;
grant select on public.purchase_orders to authenticated;

create function public.create_po(
  p_business uuid, p_supplier uuid, p_items jsonb, p_expected date default null, p_note text default null, p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_id   uuid := coalesce(p_id, gen_random_uuid());
  v_it   jsonb;
  v_prod public.products%rowtype;
  v_rows jsonb := '[]'::jsonb;
  v_est  numeric := 0;
  v_qty  numeric;
  v_cost numeric;
  v_num  text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_today date;
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa membuat pesanan ke pemasok' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('po:' || p_business::text));
  if exists (select 1 from public.purchase_orders o where o.id = v_id) then
    if exists (select 1 from public.purchase_orders o where o.id = v_id and o.business_id = p_business) then return v_id; end if;
    raise exception 'Kunci pesanan sudah dipakai';
  end if;
  select (now() at time zone b.timezone)::date into v_today from public.businesses b where b.id = p_business;
  if not exists (select 1 from public.suppliers s where s.id = p_supplier and s.business_id = p_business) then
    raise exception 'Pemasok tidak ditemukan';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Pesanan harus berisi 1 sampai 100 barang';
  end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  if p_expected is not null and p_expected < v_today then raise exception 'Tanggal perkiraan tiba tidak boleh sebelum hari ini'; end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct e->>'product_id') from jsonb_array_elements(p_items) e) then
    raise exception 'Ada barang yang muncul dua kali. Gabungkan jumlahnya.';
  end if;
  for v_it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_it) <> 'object' then raise exception 'Data barang tidak valid'; end if;
    begin v_qty := (v_it->>'qty')::numeric; v_cost := (v_it->>'cost')::numeric; exception when others then raise exception 'Jumlah atau harga beli tidak valid'; end;
    if not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000 or v_qty <> round(v_qty, 3)
       or not public.num_ok(v_cost) or v_cost < 0 or v_cost > 100000000000 then
      raise exception 'Jumlah atau harga beli tidak valid';
    end if;
    select * into v_prod from public.products p where p.id = (v_it->>'product_id')::uuid and p.business_id = p_business;
    if not found then raise exception 'Barang tidak ditemukan'; end if;
    v_est := v_est + round(v_qty * v_cost, 2);
    v_rows := v_rows || jsonb_build_object('product_id', v_prod.id, 'name', v_prod.name, 'unit', v_prod.unit, 'qty', v_qty, 'cost', round(v_cost, 2));
  end loop;
  v_num := 'PO-' || lpad(((select count(*) from public.purchase_orders o where o.business_id = p_business) + 1)::text, 5, '0');
  insert into public.purchase_orders (id, business_id, number, supplier_id, items, est_total, expected_on, note, created_by)
  values (v_id, p_business, v_num, p_supplier, v_rows, v_est, p_expected, v_note, v_uid);
  perform public.log_activity(p_business, 'po_dibuat', jsonb_build_object('nomor', v_num, 'perkiraan', v_est));
  return v_id;
end $$;
revoke all on function public.create_po(uuid, uuid, jsonb, date, text, uuid) from public, anon;
grant execute on function public.create_po(uuid, uuid, jsonb, date, text, uuid) to authenticated;

create function public.cancel_po(p_po uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_o public.purchase_orders%rowtype;
begin
  select * into v_o from public.purchase_orders where id = p_po for update;
  if not found or v_uid is null or not public.has_role(v_o.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_o.status <> 'buka' then raise exception 'Pesanan sudah ditutup'; end if;
  update public.purchase_orders set status = 'batal', closed_at = now() where id = p_po;
  perform public.log_activity(v_o.business_id, 'po_dibatalkan', jsonb_build_object('nomor', v_o.number));
end $$;
revoke all on function public.cancel_po(uuid) from public, anon;
grant execute on function public.cancel_po(uuid) to authenticated;

-- Barang datang: p_items (opsional) berisi jumlah dan harga sebenarnya; baris tanpa jumlah dianggap tidak datang
create function public.receive_po(
  p_po uuid, p_items jsonb default null, p_paid numeric default 0, p_account text default 'tunai',
  p_due date default null, p_purchase_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_o   public.purchase_orders%rowtype;
  v_use jsonb;
  v_pid uuid := coalesce(p_purchase_id, gen_random_uuid());
begin
  select * into v_o from public.purchase_orders where id = p_po for update;
  if not found or v_uid is null or not public.has_role(v_o.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_o.status <> 'buka' then
    if v_o.status = 'diterima' and v_o.purchase_id = p_purchase_id and p_purchase_id is not null then return v_o.purchase_id; end if;
    raise exception 'Pesanan sudah ditutup';
  end if;
  if p_items is null then
    select jsonb_agg(jsonb_build_object('product_id', e->>'product_id', 'qty', (e->>'qty')::numeric, 'cost', (e->>'cost')::numeric))
      into v_use from jsonb_array_elements(v_o.items) e;
  else
    if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 100 or exists (select 1 from jsonb_array_elements(p_items) e where jsonb_typeof(e) <> 'object') then
      raise exception 'Isi daftar barang tidak valid';
    end if;
    -- hanya barang yang ada di pesanan; baris berjumlah nol dilewati
    if exists (select 1 from jsonb_array_elements(p_items) e where not exists (select 1 from jsonb_array_elements(v_o.items) o where o->>'product_id' = e->>'product_id')) then
      raise exception 'Ada barang yang tidak ada di pesanan ini';
    end if;
    select jsonb_agg(jsonb_build_object('product_id', e->>'product_id', 'qty', (e->>'qty')::numeric, 'cost', (e->>'cost')::numeric))
      into v_use from jsonb_array_elements(p_items) e where coalesce((e->>'qty')::numeric, 0) > 0;
  end if;
  if v_use is null then raise exception 'Tidak ada barang yang diterima. Batalkan pesanan jika barang tidak datang.'; end if;
  v_pid := public.create_purchase(v_o.business_id, v_use, v_o.supplier_id, p_paid, p_account, p_due, 'Dari ' || v_o.number, v_pid);
  update public.purchase_orders set status = 'diterima', purchase_id = v_pid, closed_at = now() where id = p_po;
  perform public.log_activity(v_o.business_id, 'po_diterima', jsonb_build_object('nomor', v_o.number));
  return v_pid;
end $$;
revoke all on function public.receive_po(uuid, jsonb, numeric, text, date, uuid) from public, anon;
grant execute on function public.receive_po(uuid, jsonb, numeric, text, date, uuid) to authenticated;
