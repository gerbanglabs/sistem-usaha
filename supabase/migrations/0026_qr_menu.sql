-- 0026: QR menu dan pesan mandiri. Pelanggan (tanpa akun) memindai QR, memilih menu, mengirim pesanan.
-- Pesanan MASUK ANTREAN dulu (self_orders); baru jadi pesanan terbuka (open_bills) setelah diterima staf.
-- Jadi pelanggan anonim tidak pernah menulis ke penjualan, stok, atau kas.
-- PERHATIAN KEAMANAN: tiga fungsi di bawah sengaja dibuka untuk anon (public_menu, place_self_order, self_order_status).
create table public.menu_settings (
  business_id   uuid primary key references public.businesses(id) on delete cascade,
  slug          text not null unique check (slug ~ '^[a-z0-9]{6,24}$'),
  enabled       boolean not null default false,
  excluded      uuid[] not null default '{}' check (cardinality(excluded) <= 500),
  welcome       text check (welcome is null or length(welcome) <= 200),
  require_table boolean not null default false,
  updated_at    timestamptz not null default now()
);
alter table public.menu_settings enable row level security;
create policy menu_settings_select on public.menu_settings for select to authenticated
  using (public.has_role(business_id, array['owner','admin']::public.member_role[]));
revoke all on public.menu_settings from public, anon, authenticated;
grant select on public.menu_settings to authenticated;

create table public.self_orders (
  id            uuid primary key,
  business_id   uuid not null references public.businesses(id) on delete cascade,
  number        text not null,
  table_label   text check (table_label is null or length(table_label) <= 20),
  customer_name text check (customer_name is null or length(customer_name) <= 40),
  items         jsonb not null,
  est_total     numeric(14,2) not null default 0,
  note          text check (note is null or length(note) <= 200),
  status        text not null default 'baru' check (status in ('baru','diterima','ditolak')),
  reason        text check (reason is null or length(reason) <= 100),
  open_bill_id  uuid references public.open_bills(id) on delete set null,
  handled_by    uuid references auth.users(id) on delete set null,
  handled_at    timestamptz,
  created_at    timestamptz not null default now()
);
create unique index self_orders_number_unik on public.self_orders (business_id, number);
create index self_orders_biz_idx on public.self_orders (business_id, status, created_at desc);
alter table public.self_orders enable row level security;
create policy self_orders_select on public.self_orders for select to authenticated using (public.is_member(business_id));
revoke all on public.self_orders from public, anon, authenticated;
grant select on public.self_orders to authenticated;

-- Pemilik/admin: nyalakan menu, pilih yang disembunyikan, buat tautan (slug acak)
create function public.save_menu_settings(
  p_business uuid, p_enabled boolean, p_excluded uuid[] default '{}', p_welcome text default null,
  p_require_table boolean default false, p_regen boolean default false
) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_slug text; v_cur public.menu_settings%rowtype; v_ex uuid[]; v_w text := nullif(btrim(coalesce(p_welcome, '')), '');
  v_try int := 0;
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengatur menu QR' using errcode = '42501';
  end if;
  if v_w is not null and length(v_w) > 200 then raise exception 'Sambutan terlalu panjang (maksimal 200 huruf)'; end if;
  if coalesce(cardinality(p_excluded), 0) > 500 then raise exception 'Terlalu banyak barang disembunyikan'; end if;
  select coalesce(array_agg(p.id), '{}') into v_ex from public.products p
   where p.business_id = p_business and p.id = any(coalesce(p_excluded, '{}'));
  select * into v_cur from public.menu_settings where business_id = p_business for update;
  if found and not coalesce(p_regen, false) then
    update public.menu_settings set enabled = coalesce(p_enabled, false), excluded = v_ex, welcome = v_w,
           require_table = coalesce(p_require_table, false), updated_at = now() where business_id = p_business;
    v_slug := v_cur.slug;
  else
    loop
      v_slug := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
      exit when not exists (select 1 from public.menu_settings m where m.slug = v_slug);
      v_try := v_try + 1; if v_try > 10 then raise exception 'Gagal membuat tautan menu, coba lagi'; end if;
    end loop;
    insert into public.menu_settings (business_id, slug, enabled, excluded, welcome, require_table)
    values (p_business, v_slug, coalesce(p_enabled, false), v_ex, v_w, coalesce(p_require_table, false))
    on conflict (business_id) do update set slug = excluded.slug, enabled = excluded.enabled, excluded = excluded.excluded,
           welcome = excluded.welcome, require_table = excluded.require_table, updated_at = now();
  end if;
  perform public.log_activity(p_business, 'menu_qr_diatur', jsonb_build_object('aktif', coalesce(p_enabled, false), 'tautan_baru', coalesce(p_regen, false)));
  return v_slug;
end $$;
revoke all on function public.save_menu_settings(uuid, boolean, uuid[], text, boolean, boolean) from public, anon;
grant execute on function public.save_menu_settings(uuid, boolean, uuid[], text, boolean, boolean) to authenticated;

-- PUBLIK: isi menu. Hanya nama, harga, satuan, kategori, ketersediaan. Tidak ada modal atau stok angka.
create function public.public_menu(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_m public.menu_settings%rowtype; v_b public.businesses%rowtype; v_prod jsonb; v_cat jsonb;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]{6,24}$' then return null; end if;
  select * into v_m from public.menu_settings where slug = p_slug and enabled;
  if not found then return null; end if;
  select * into v_b from public.businesses where id = v_m.business_id;
  if public.biz_access(v_m.business_id) = 'berakhir' then
    return jsonb_build_object('nama', v_b.name, 'tutup', true);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'price', p.price, 'unit', p.unit, 'category_id', p.category_id,
           'tersedia', (not p.track_stock or p.stock > 0 or v_b.allow_negative_stock)) order by p.name), '[]'::jsonb) into v_prod
    from (select * from public.products x where x.business_id = v_m.business_id and x.active and not x.bahan
             and not (x.id = any(v_m.excluded)) order by x.name limit 500) p;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name), '[]'::jsonb) into v_cat
    from public.categories c where c.business_id = v_m.business_id
     and exists (select 1 from public.products x where x.category_id = c.id and x.active and not x.bahan and not (x.id = any(v_m.excluded)));
  return jsonb_build_object('nama', v_b.name, 'tutup', false, 'sambutan', v_m.welcome, 'wajib_meja', v_m.require_table,
                            'kategori', v_cat, 'produk', v_prod);
end $$;
revoke all on function public.public_menu(text) from public;
grant execute on function public.public_menu(text) to anon, authenticated;

-- PUBLIK: kirim pesanan ke antrean. Harga selalu dari database. Dibatasi agar tidak bisa membanjiri antrean.
create function public.place_self_order(
  p_slug text, p_table text, p_name text, p_items jsonb, p_note text, p_key uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m public.menu_settings%rowtype; v_b public.businesses%rowtype;
  v_tbl text := nullif(btrim(coalesce(p_table, '')), '');
  v_nm  text := nullif(btrim(coalesce(p_name, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_it jsonb; v_prod public.products%rowtype; v_qty numeric; v_n text; v_rows jsonb := '[]'::jsonb; v_est numeric := 0; v_num text;
  v_ex public.self_orders%rowtype;
begin
  if p_key is null then raise exception 'Permintaan tidak valid'; end if;
  if p_slug is null or p_slug !~ '^[a-z0-9]{6,24}$' then raise exception 'Menu tidak ditemukan'; end if;
  select * into v_m from public.menu_settings where slug = p_slug and enabled;
  if not found then raise exception 'Menu tidak ditemukan'; end if;
  perform pg_advisory_xact_lock(hashtext('qr:' || v_m.business_id::text));
  select * into v_ex from public.self_orders where id = p_key;
  if found then
    if v_ex.business_id = v_m.business_id then return jsonb_build_object('id', v_ex.id, 'number', v_ex.number); end if;
    raise exception 'Permintaan tidak valid';
  end if;
  select * into v_b from public.businesses where id = v_m.business_id;
  if public.biz_access(v_m.business_id) = 'berakhir' then raise exception 'Menu sedang tutup'; end if;
  if v_tbl is not null and v_tbl !~ '^[A-Za-z0-9 ._/#-]{1,20}$' then raise exception 'Nomor meja tidak valid (huruf, angka, spasi, maksimal 20)'; end if;
  if v_m.require_table and v_tbl is null then raise exception 'Isi nomor meja'; end if;
  if v_nm is not null and (length(v_nm) > 40 or v_nm ~ '[[:cntrl:]]') then raise exception 'Nama terlalu panjang (maksimal 40 huruf)'; end if;
  if v_note is not null and (length(v_note) > 200 or v_note ~ '[[:cntrl:]]') then raise exception 'Catatan terlalu panjang (maksimal 200 huruf)'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Pilih 1 sampai 30 menu';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct e->>'product_id') from jsonb_array_elements(p_items) e) then
    raise exception 'Ada menu yang dipilih dua kali';
  end if;
  -- pembatas banjir
  if (select count(*) from public.self_orders o where o.business_id = v_m.business_id and o.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Sedang ramai, coba lagi sebentar lagi';
  end if;
  if (select count(*) from public.self_orders o where o.business_id = v_m.business_id and o.status = 'baru' and o.created_at > now() - interval '3 hours') >= 80 then
    raise exception 'Antrean pesanan penuh. Silakan panggil pelayan';
  end if;
  if v_tbl is not null and (select count(*) from public.self_orders o where o.business_id = v_m.business_id and o.status = 'baru'
        and o.created_at > now() - interval '3 hours' and lower(o.table_label) = lower(v_tbl)) >= 3 then
    raise exception 'Meja ini sudah punya 3 pesanan yang menunggu. Silakan panggil pelayan';
  end if;

  for v_it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_it) <> 'object' then raise exception 'Data menu tidak valid'; end if;
    begin v_qty := (v_it->>'qty')::numeric; exception when others then raise exception 'Jumlah tidak valid'; end;
    if not public.num_ok(v_qty) or v_qty < 1 or v_qty > 50 or v_qty <> trunc(v_qty) then raise exception 'Jumlah harus bilangan bulat 1 sampai 50'; end if;
    v_n := nullif(btrim(coalesce(v_it->>'note', '')), '');
    if v_n is not null and (length(v_n) > 100 or v_n ~ '[[:cntrl:]]') then raise exception 'Catatan menu terlalu panjang (maksimal 100 huruf)'; end if;
    begin
      select * into v_prod from public.products p
       where p.id = (v_it->>'product_id')::uuid and p.business_id = v_m.business_id and p.active and not p.bahan
         and not (p.id = any(v_m.excluded));
    exception when invalid_text_representation then raise exception 'Menu tidak valid';
    end;
    if not found then raise exception 'Ada menu yang sudah tidak tersedia'; end if;
    if v_prod.track_stock and v_prod.stock < v_qty and not v_b.allow_negative_stock then raise exception '% sedang habis', v_prod.name; end if;
    v_est := v_est + round(v_prod.price * v_qty, 2);
    v_rows := v_rows || jsonb_build_object('product_id', v_prod.id, 'name', v_prod.name, 'qty', v_qty, 'price', v_prod.price, 'note', v_n);
  end loop;

  v_num := 'QR-' || lpad(((select count(*) from public.self_orders o where o.business_id = v_m.business_id) + 1)::text, 5, '0');
  insert into public.self_orders (id, business_id, number, table_label, customer_name, items, est_total, note)
  values (p_key, v_m.business_id, v_num, v_tbl, v_nm, v_rows, v_est, v_note);
  return jsonb_build_object('id', p_key, 'number', v_num);
end $$;
revoke all on function public.place_self_order(text, text, text, jsonb, text, uuid) from public;
grant execute on function public.place_self_order(text, text, text, jsonb, text, uuid) to anon, authenticated;

-- PUBLIK: pelanggan melihat status pesanannya (kunci acak 128-bit, hanya status dan nomor)
create function public.self_order_status(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('status', o.status, 'number', o.number, 'alasan', case when o.status = 'ditolak' then o.reason end)
    from public.self_orders o where o.id = p_id;
$$;
revoke all on function public.self_order_status(uuid) from public;
grant execute on function public.self_order_status(uuid) to anon, authenticated;

-- Staf (semua peran): terima pesanan -> jadi pesanan terbuka lewat save_open_bill yang sudah ada
create function public.accept_self_order(p_id uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_o public.self_orders%rowtype; v_items jsonb; v_label text; v_bill uuid;
begin
  select * into v_o from public.self_orders where id = p_id for update;
  if not found or v_uid is null or not public.is_member(v_o.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_o.status <> 'baru' then raise exception 'Pesanan ini sudah diproses'; end if;
  select jsonb_agg(jsonb_build_object('product_id', e->>'product_id', 'qty', (e->>'qty')::numeric,
                   'note', nullif(concat_ws(' ', e->>'note', ''), ''))) into v_items from jsonb_array_elements(v_o.items) e;
  v_label := left(concat_ws(' · ', v_o.table_label, v_o.customer_name, case when v_o.table_label is null and v_o.customer_name is null then v_o.number end), 60);
  if exists (select 1 from public.open_bills b where b.business_id = v_o.business_id and b.status = 'buka' and lower(btrim(b.label)) = lower(btrim(v_label))) then
    v_label := left(v_label, 50) || ' ' || right(v_o.number, 5);
  end if;
  v_bill := public.save_open_bill(v_o.business_id, null, v_label, v_items);
  update public.self_orders set status = 'diterima', open_bill_id = v_bill, handled_by = v_uid, handled_at = now() where id = p_id;
  perform public.log_activity(v_o.business_id, 'pesanan_qr_diterima', jsonb_build_object('nomor', v_o.number, 'meja', v_o.table_label));
  return v_bill;
end $$;
revoke all on function public.accept_self_order(uuid) from public, anon;
grant execute on function public.accept_self_order(uuid) to authenticated;

create function public.reject_self_order(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_o public.self_orders%rowtype; v_r text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_o from public.self_orders where id = p_id for update;
  if not found or auth.uid() is null or not public.is_member(v_o.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_o.status <> 'baru' then raise exception 'Pesanan ini sudah diproses'; end if;
  if v_r is not null and length(v_r) > 100 then raise exception 'Alasan terlalu panjang (maksimal 100 huruf)'; end if;
  update public.self_orders set status = 'ditolak', reason = v_r, handled_by = auth.uid(), handled_at = now() where id = p_id;
  perform public.log_activity(v_o.business_id, 'pesanan_qr_ditolak', jsonb_build_object('nomor', v_o.number));
end $$;
revoke all on function public.reject_self_order(uuid, text) from public, anon;
grant execute on function public.reject_self_order(uuid, text) to authenticated;

-- Pemilik/admin: bersihkan antrean (mis. bila dibanjiri pesanan iseng)
create function public.reject_all_self_orders(p_business uuid) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n int;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa membersihkan antrean' using errcode = '42501';
  end if;
  update public.self_orders set status = 'ditolak', reason = 'Dibersihkan', handled_by = auth.uid(), handled_at = now()
   where business_id = p_business and status = 'baru';
  get diagnostics v_n = row_count;
  perform public.log_activity(p_business, 'pesanan_qr_dibersihkan', jsonb_build_object('jumlah', v_n));
  return v_n;
end $$;
revoke all on function public.reject_all_self_orders(uuid) from public, anon;
grant execute on function public.reject_all_self_orders(uuid) to authenticated;
