-- 0023: Banyak cabang/gudang. Setiap cabang tetap satu "usaha" sendiri (stok, kas, laporan, tim terpisah),
-- sehingga fitur lama tidak tersentuh. Migrasi ini hanya menambah: (1) transfer stok antar usaha milik
-- orang yang sama, (2) ringkasan gabungan semua cabang.
create table public.stock_transfers (
  id            uuid primary key default gen_random_uuid(),
  from_business uuid not null references public.businesses(id) on delete cascade,
  to_business   uuid not null references public.businesses(id) on delete cascade,
  number        text not null,
  items         jsonb not null,
  note          text check (note is null or length(note) <= 300),
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (from_business <> to_business)
);
create unique index stock_transfers_number_unik on public.stock_transfers (from_business, number);
create index stock_transfers_from_idx on public.stock_transfers (from_business, created_at desc);
create index stock_transfers_to_idx on public.stock_transfers (to_business, created_at desc);
alter table public.stock_transfers enable row level security;
create policy transfers_select on public.stock_transfers for select to authenticated
  using (public.has_role(from_business, array['owner','admin']::public.member_role[])
      or public.has_role(to_business,   array['owner','admin']::public.member_role[]));
revoke all on public.stock_transfers from public, anon, authenticated;
grant select on public.stock_transfers to authenticated;

-- Kirim stok dari p_from ke p_to. Pemanggil harus pemilik/admin di KEDUA usaha.
-- Barang tujuan dicocokkan lewat barcode, lalu nama (tanpa beda huruf besar/kecil); bila tidak ada, dibuat baru.
create function public.transfer_stock(p_from uuid, p_to uuid, p_items jsonb, p_note text default null, p_id uuid default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_id   uuid := coalesce(p_id, gen_random_uuid());
  v_it   jsonb;
  v_src  public.products%rowtype;
  v_dst  public.products%rowtype;
  v_qty  numeric;
  v_num  text;
  v_rows jsonb := '[]'::jsonb;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_to_name text;
  v_from_name text;
  v_made boolean;
begin
  if v_uid is null
     or not public.has_role(p_from, array['owner','admin']::public.member_role[])
     or not public.has_role(p_to,   array['owner','admin']::public.member_role[]) then
    raise exception 'Anda harus pemilik atau admin di kedua cabang' using errcode = '42501';
  end if;
  if p_from = p_to then raise exception 'Cabang asal dan tujuan harus berbeda'; end if;
  perform pg_advisory_xact_lock(hashtext('transfer:' || p_from::text));
  if exists (select 1 from public.stock_transfers t where t.id = v_id) then
    if exists (select 1 from public.stock_transfers t where t.id = v_id and t.from_business = p_from and t.to_business = p_to) then return v_id; end if;
    raise exception 'Kunci transfer sudah dipakai';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Transfer harus berisi 1 sampai 100 barang';
  end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct e->>'product_id') from jsonb_array_elements(p_items) e) then
    raise exception 'Ada barang yang muncul dua kali. Gabungkan jumlahnya.';
  end if;
  select name into v_from_name from public.businesses where id = p_from;
  select name into v_to_name   from public.businesses where id = p_to;
  v_num := 'TF-' || lpad(((select count(*) from public.stock_transfers t where t.from_business = p_from) + 1)::text, 5, '0');
  insert into public.stock_transfers (id, from_business, to_business, number, items, note, created_by)
  values (v_id, p_from, p_to, v_num, '[]'::jsonb, v_note, v_uid);

  for v_it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_it) <> 'object' then raise exception 'Data barang tidak valid'; end if;
    begin v_qty := (v_it->>'qty')::numeric; exception when others then raise exception 'Jumlah barang tidak valid'; end;
    if not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000 or v_qty <> round(v_qty, 3) then raise exception 'Jumlah barang tidak valid'; end if;
    select * into v_src from public.products p where p.id = (v_it->>'product_id')::uuid and p.business_id = p_from for update;
    if not found then raise exception 'Barang tidak ditemukan di cabang asal'; end if;
    if not v_src.track_stock then raise exception '% tidak dihitung stoknya, tidak bisa ditransfer', v_src.name; end if;
    if v_src.stock < v_qty then raise exception 'Stok % tidak cukup (sisa %)', v_src.name, trim_scale(v_src.stock); end if;

    -- cari barang yang sama di tujuan
    v_made := false;
    v_dst := null;
    if v_src.barcode is not null then
      select * into v_dst from public.products p where p.business_id = p_to and p.barcode = v_src.barcode for update;
    end if;
    if v_dst.id is null then
      select * into v_dst from public.products p
       where p.business_id = p_to and p.active and lower(btrim(p.name)) = lower(btrim(v_src.name))
       order by p.created_at, p.id limit 1 for update;
    end if;
    if v_dst.id is null then
      insert into public.products (business_id, name, price, cost, unit, track_stock, stock, min_stock, barcode)
      values (p_to, v_src.name, v_src.price, v_src.cost, v_src.unit, true, 0, 0, v_src.barcode)
      returning * into v_dst;
      v_made := true;
    elsif not v_dst.track_stock then
      raise exception 'Barang % di cabang tujuan tidak dihitung stoknya', v_dst.name;
    end if;

    update public.products set stock = stock - v_qty where id = v_src.id;
    insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
    values (p_from, v_src.id, 'keluar', -v_qty, v_src.stock - v_qty, v_id, 'Transfer ' || v_num || ' ke ' || v_to_name, v_uid);
    perform public.consume_lots(v_src.id, v_qty);

    update public.products set stock = stock + v_qty where id = v_dst.id;
    insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
    values (p_to, v_dst.id, 'masuk', v_qty, v_dst.stock + v_qty, v_id, 'Transfer ' || v_num || ' dari ' || v_from_name, v_uid);

    v_rows := v_rows || jsonb_build_object('name', v_src.name, 'unit', v_src.unit, 'qty', v_qty, 'dibuat_baru', v_made);
  end loop;

  update public.stock_transfers set items = v_rows where id = v_id;
  perform public.log_activity(p_from, 'transfer_keluar', jsonb_build_object('nomor', v_num, 'ke', v_to_name, 'barang', jsonb_array_length(v_rows)));
  perform public.log_activity(p_to,   'transfer_masuk',  jsonb_build_object('nomor', v_num, 'dari', v_from_name, 'barang', jsonb_array_length(v_rows)));
  return v_id;
end $$;
revoke all on function public.transfer_stock(uuid, uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.transfer_stock(uuid, uuid, jsonb, text, uuid) to authenticated;

-- Ringkasan gabungan: hanya cabang yang pemanggilnya pemilik/admin. Memakai rpt_summary yang sama dengan laporan biasa.
create function public.rpt_semua_cabang(p_period text)
returns table (business_id uuid, name text, omzet numeric, laba numeric, trx bigint, piutang numeric)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_b record; v_s record;
begin
  if v_uid is null then raise exception 'Belum masuk' using errcode = '42501'; end if;
  for v_b in
    select b.id, b.name from public.members m join public.businesses b on b.id = m.business_id
     where m.user_id = v_uid and m.role in ('owner','admin') order by b.name, b.id
  loop
    select * into v_s from public.rpt_summary(v_b.id, p_period);
    business_id := v_b.id; name := v_b.name; omzet := v_s.omzet; laba := v_s.laba; trx := v_s.trx; piutang := v_s.piutang;
    return next;
  end loop;
end $$;
revoke all on function public.rpt_semua_cabang(text) from public, anon;
grant execute on function public.rpt_semua_cabang(text) to authenticated;
