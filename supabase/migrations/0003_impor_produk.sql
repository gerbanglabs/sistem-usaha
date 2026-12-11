-- 0003: impor produk massal (dari Excel/CSV). Jalankan SETELAH 0001 dan 0002.
-- Semua pemeriksaan diulang di sini; server tidak percaya hasil pemeriksaan di browser.

create or replace function public.import_products(p_business uuid, p_rows jsonb, p_default_track boolean default true)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_row     jsonb;
  v_i       int := 0;
  v_name    text;
  v_unit    text;
  v_barcode text;
  v_cat     text;
  v_cat_id  uuid;
  v_price   numeric;
  v_cost    numeric;
  v_stock   numeric;
  v_min     numeric;
  v_track   boolean;
  v_pid     uuid;
  v_made    int := 0;
  v_skip    int := 0;
  v_skipped jsonb := '[]'::jsonb;
  c_max     constant numeric := 100000000000;  -- 1e11, jauh di bawah batas numeric(14,2)
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengimpor produk' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'Data impor tidak valid'; end if;
  if jsonb_array_length(p_rows) = 0 then raise exception 'Tidak ada baris untuk diimpor'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'Maksimal 500 baris sekali impor'; end if;

  perform pg_advisory_xact_lock(hashtext('impor:' || p_business::text));

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    if jsonb_typeof(v_row) <> 'object' then raise exception 'Baris %: format tidak valid', v_i; end if;

    v_name := btrim(coalesce(v_row->>'name', ''));
    if length(v_name) not between 1 and 120 then raise exception 'Baris %: nama wajib diisi (maksimal 120 huruf)', v_i; end if;

    begin
      v_price := (v_row->>'price')::numeric;
      v_cost  := coalesce(nullif(v_row->>'cost', '')::numeric, 0);
      v_stock := nullif(v_row->>'stock', '')::numeric;
      v_min   := coalesce(nullif(v_row->>'min_stock', '')::numeric, 0);
    exception when others then
      raise exception 'Baris % (%): harga atau stok bukan angka', v_i, v_name;
    end;
    if v_price is null or not public.num_ok(v_price) or v_price < 0 or v_price > c_max then
      raise exception 'Baris % (%): harga jual tidak valid', v_i, v_name;
    end if;
    if not public.num_ok(v_cost) or v_cost < 0 or v_cost > c_max then
      raise exception 'Baris % (%): harga modal tidak valid', v_i, v_name;
    end if;
    if v_stock is not null and (not public.num_ok(v_stock) or v_stock < 0 or v_stock > 1000000000) then
      raise exception 'Baris % (%): stok tidak valid', v_i, v_name;
    end if;
    if not public.num_ok(v_min) or v_min < 0 or v_min > 1000000000 then
      raise exception 'Baris % (%): stok minimum tidak valid', v_i, v_name;
    end if;

    v_unit := coalesce(nullif(btrim(coalesce(v_row->>'unit', '')), ''), 'pcs');
    if length(v_unit) > 20 then raise exception 'Baris % (%): satuan terlalu panjang', v_i, v_name; end if;
    v_barcode := nullif(btrim(coalesce(v_row->>'barcode', '')), '');
    if v_barcode is not null and length(v_barcode) > 64 then raise exception 'Baris % (%): barcode terlalu panjang', v_i, v_name; end if;
    v_cat := nullif(btrim(coalesce(v_row->>'category', '')), '');
    if v_cat is not null and length(v_cat) > 60 then raise exception 'Baris % (%): kategori terlalu panjang', v_i, v_name; end if;
    v_track := case when v_row ? 'track' and jsonb_typeof(v_row->'track') = 'boolean' then (v_row->>'track')::boolean
                    when v_stock is not null then true else p_default_track end;

    -- barcode kembar (di database atau sudah dibuat di impor ini) dilewati, bukan menggagalkan semuanya
    if v_barcode is not null and exists (select 1 from public.products p where p.business_id = p_business and p.barcode = v_barcode) then
      v_skip := v_skip + 1;
      if jsonb_array_length(v_skipped) < 50 then
        v_skipped := v_skipped || jsonb_build_object('baris', v_i, 'nama', v_name, 'alasan', 'Barcode sudah dipakai produk lain');
      end if;
      continue;
    end if;

    v_cat_id := null;
    if v_cat is not null then
      select c.id into v_cat_id from public.categories c where c.business_id = p_business and lower(c.name) = lower(v_cat) limit 1;
      if v_cat_id is null then
        insert into public.categories (business_id, name) values (p_business, v_cat) returning id into v_cat_id;
      end if;
    end if;

    insert into public.products (business_id, category_id, name, price, cost, unit, track_stock, min_stock, barcode, active)
    values (p_business, v_cat_id, v_name, v_price, v_cost, v_unit, v_track, case when v_track then v_min else 0 end, v_barcode, true)
    returning id into v_pid;

    if v_track and coalesce(v_stock, 0) > 0 then
      update public.products set stock = v_stock where id = v_pid;
      insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, note, created_by)
      values (p_business, v_pid, 'masuk', v_stock, v_stock, 'Stok awal (impor)', v_uid);
    end if;
    v_made := v_made + 1;
  end loop;

  perform public.log_activity(p_business, 'produk_diimpor', jsonb_build_object('dibuat', v_made, 'dilewati', v_skip));
  return jsonb_build_object('dibuat', v_made, 'dilewati', v_skip, 'daftar_dilewati', v_skipped);
end $$;

revoke all on function public.import_products(uuid, jsonb, boolean) from public, anon;
grant execute on function public.import_products(uuid, jsonb, boolean) to authenticated;
