-- 0006: hapus usaha permanen, dan impor pembaruan produk. Jalankan SETELAH 0001-0005.

----------------------------------------------------------------------------------------------
-- Masa coba tidak bisa diulang dengan menghapus usaha lalu membuat lagi
----------------------------------------------------------------------------------------------
create table public.trial_used (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.trial_used enable row level security;
revoke all on public.trial_used from public, anon, authenticated;

create or replace function public.trg_businesses_trial() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.paid_until := null; new.plan_tier := 'trial'; new.plan_code := null;
  if auth.uid() is not null and (
       exists (select 1 from public.members m where m.user_id = auth.uid() and m.role = 'owner')
    or exists (select 1 from public.trial_used t where t.user_id = auth.uid())) then
    new.trial_ends := now();
  else
    new.trial_ends := now() + interval '14 days';
  end if;
  return new;
end $$;

----------------------------------------------------------------------------------------------
-- Riwayat retur tetap tidak bisa diubah/dihapus, kecuali ikut terhapus bersama usahanya
----------------------------------------------------------------------------------------------
create function public.trg_append_only_usaha() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.businesses b where b.id = old.business_id) then
    return old;  -- usahanya sendiri sedang dihapus
  end if;
  raise exception 'Data ini tidak bisa diubah atau dihapus';
end $$;
revoke all on function public.trg_append_only_usaha() from public, anon, authenticated;
drop trigger sale_returns_ro on public.sale_returns;
create trigger sale_returns_ro before update or delete on public.sale_returns for each row execute function public.trg_append_only_usaha();

----------------------------------------------------------------------------------------------
-- Hapus usaha (hanya pemilik; harus mengetik nama usaha persis)
----------------------------------------------------------------------------------------------
create function public.delete_business(p_business uuid, p_confirm text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_name text;
begin
  if v_uid is null or not public.has_role(p_business, array['owner']::public.member_role[]) then
    raise exception 'Usaha tidak ditemukan atau Anda bukan pemiliknya' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('hapus-usaha:' || p_business::text));
  select name into v_name from public.businesses where id = p_business for update;
  if not found then raise exception 'Usaha tidak ditemukan'; end if;
  if btrim(coalesce(p_confirm, '')) is distinct from v_name then
    raise exception 'Nama usaha yang diketik tidak sama';
  end if;
  -- pemilik usaha ini tidak mendapat masa coba baru
  insert into public.trial_used (user_id)
    select m.user_id from public.members m where m.business_id = p_business and m.role = 'owner'
    on conflict do nothing;
  delete from public.businesses where id = p_business;   -- seluruh data usaha ikut terhapus (cascade)
end $$;
revoke all on function public.delete_business(uuid, text) from public, anon;
grant execute on function public.delete_business(uuid, text) to authenticated;

----------------------------------------------------------------------------------------------
-- Impor pembaruan: ubah harga/modal/satuan/stok minimum/kategori produk yang sudah ada.
-- Dicocokkan lewat barcode, atau nama persis bila tanpa barcode. Kolom kosong tidak mengubah apa pun.
-- Stok sengaja tidak diubah di sini (perubahan stok harus lewat catatan stok).
----------------------------------------------------------------------------------------------
create function public.update_products(p_business uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_row     jsonb;
  v_i       int := 0;
  v_name    text; v_barcode text; v_unit text; v_cat text;
  v_price   numeric; v_cost numeric; v_min numeric;
  v_ids     uuid[];
  v_cat_id  uuid;
  v_done    int := 0;
  v_skip    int := 0;
  v_skipped jsonb := '[]'::jsonb;
  v_seen    uuid[] := '{}';
  v_why     text;
  c_max     constant numeric := 100000000000;
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa memperbarui produk' using errcode = '42501';
  end if;
  if public.biz_access(p_business) = 'berakhir' then raise exception 'Langganan berakhir. Perpanjang untuk mengubah data'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'Data impor tidak valid'; end if;
  if jsonb_array_length(p_rows) = 0 then raise exception 'Tidak ada baris untuk diperbarui'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'Maksimal 500 baris sekali impor'; end if;
  perform pg_advisory_xact_lock(hashtext('impor:' || p_business::text));

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    if jsonb_typeof(v_row) <> 'object' then raise exception 'Baris %: format tidak valid', v_i; end if;
    v_name    := btrim(coalesce(v_row->>'name', ''));
    v_barcode := nullif(btrim(coalesce(v_row->>'barcode', '')), '');
    v_unit    := nullif(btrim(coalesce(v_row->>'unit', '')), '');
    v_cat     := nullif(btrim(coalesce(v_row->>'category', '')), '');
    if length(v_name) > 120 or length(coalesce(v_barcode,'')) > 64 or length(coalesce(v_unit,'')) > 20 or length(coalesce(v_cat,'')) > 60 then
      raise exception 'Baris %: ada isian yang terlalu panjang', v_i;
    end if;
    if v_name = '' and v_barcode is null then raise exception 'Baris %: isi barcode atau nama untuk mencari produk', v_i; end if;
    begin
      v_price := nullif(v_row->>'price', '')::numeric;
      v_cost  := nullif(v_row->>'cost', '')::numeric;
      v_min   := nullif(v_row->>'min_stock', '')::numeric;
    exception when others then
      raise exception 'Baris % (%): harga atau stok minimum bukan angka', v_i, v_name;
    end;
    if v_price is not null and (not public.num_ok(v_price) or v_price < 0 or v_price > c_max) then raise exception 'Baris % (%): harga jual tidak valid', v_i, v_name; end if;
    if v_cost  is not null and (not public.num_ok(v_cost)  or v_cost  < 0 or v_cost  > c_max) then raise exception 'Baris % (%): harga modal tidak valid', v_i, v_name; end if;
    if v_min   is not null and (not public.num_ok(v_min)   or v_min   < 0 or v_min   > 1000000000) then raise exception 'Baris % (%): stok minimum tidak valid', v_i, v_name; end if;

    v_why := null;
    if v_barcode is not null then
      select array_agg(p.id) into v_ids from public.products p where p.business_id = p_business and p.barcode = v_barcode;
    else
      select array_agg(p.id) into v_ids from public.products p where p.business_id = p_business and lower(p.name) = lower(v_name);
    end if;
    if v_ids is null then v_why := 'Produk tidak ditemukan';
    elsif array_length(v_ids, 1) > 1 then v_why := 'Nama sama dengan lebih dari satu produk. Pakai barcode';
    elsif v_ids[1] = any (v_seen) then v_why := 'Produk ini sudah diperbarui oleh baris di atasnya';
    end if;
    if v_why is not null then
      v_skip := v_skip + 1;
      if jsonb_array_length(v_skipped) < 50 then v_skipped := v_skipped || jsonb_build_object('baris', v_i, 'nama', coalesce(nullif(v_name, ''), v_barcode), 'alasan', v_why); end if;
      continue;
    end if;
    v_seen := v_seen || v_ids[1];

    v_cat_id := null;
    if v_cat is not null then
      select c.id into v_cat_id from public.categories c where c.business_id = p_business and lower(c.name) = lower(v_cat) limit 1;
      if v_cat_id is null then insert into public.categories (business_id, name) values (p_business, v_cat) returning id into v_cat_id; end if;
    end if;

    update public.products p set
      price       = coalesce(v_price, p.price),
      cost        = coalesce(v_cost, p.cost),
      unit        = coalesce(v_unit, p.unit),
      category_id = coalesce(v_cat_id, p.category_id),
      min_stock   = case when p.track_stock then coalesce(v_min, p.min_stock) else p.min_stock end
    where p.id = v_ids[1];
    v_done := v_done + 1;
  end loop;

  perform public.log_activity(p_business, 'produk_diperbarui_massal', jsonb_build_object('diperbarui', v_done, 'dilewati', v_skip));
  return jsonb_build_object('diperbarui', v_done, 'dilewati', v_skip, 'daftar_dilewati', v_skipped);
end $$;
revoke all on function public.update_products(uuid, jsonb) from public, anon;
grant execute on function public.update_products(uuid, jsonb) to authenticated;
