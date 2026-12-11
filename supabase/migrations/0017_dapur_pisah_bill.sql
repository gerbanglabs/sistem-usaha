-- 0017: Cetak ke dapur/bar (tandai apa yang sudah dicetak), pisah pesanan (split bill), dan gabung meja.
-- Tambahan murni di atas pesanan terbuka (0010); alur lama tidak berubah.
alter table public.open_bills add column printed jsonb not null default '[]'::jsonb check (jsonb_typeof(printed) = 'array' and jsonb_array_length(printed) <= 200);

-- Tandai isi pesanan saat ini sebagai sudah dicetak ke dapur, supaya cetakan berikutnya hanya memuat tambahan.
create function public.mark_kitchen_printed(p_bill uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_b public.open_bills%rowtype;
begin
  select * into v_b from public.open_bills where id = p_bill for update;
  if not found or v_uid is null or not public.is_member(v_b.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_b.status <> 'buka' then raise exception 'Pesanan ini sudah ditutup'; end if;
  update public.open_bills set printed = items where id = p_bill;
end $$;

-- Pisah pesanan: pindahkan sebagian barang ke pesanan terbuka baru (mis. tiap orang bayar sendiri).
-- p_moves: [{index: urutan baris mulai 0, qty: jumlah yang dipindah}]. Kirim ulang dengan p_new_id sama tidak memecah dua kali.
create function public.split_open_bill(p_bill uuid, p_moves jsonb, p_label text, p_new_id uuid default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_b     public.open_bills%rowtype;
  v_label text := btrim(coalesce(p_label, ''));
  v_new   uuid := coalesce(p_new_id, gen_random_uuid());
  v_el    jsonb;
  v_idx   int;
  v_qty   numeric;
  v_it    jsonb;
  v_pos   int;
  v_moved jsonb := '[]'::jsonb;
  v_rem   jsonb := '[]'::jsonb;
  v_mv    jsonb;
  v_seen  int[] := '{}';
  v_q     numeric;
begin
  select * into v_b from public.open_bills where id = p_bill for update;
  if not found or v_uid is null or not public.is_member(v_b.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if p_new_id is not null and exists (select 1 from public.open_bills o where o.id = p_new_id and o.business_id = v_b.business_id) then
    return p_new_id;   -- kiriman ulang
  end if;
  if v_b.status <> 'buka' then raise exception 'Pesanan ini sudah dibayar atau dibatalkan'; end if;
  if public.biz_access(v_b.business_id) = 'berakhir' then
    raise exception 'Masa langganan berakhir. Perpanjang di menu Lainnya, Langganan. Data Anda tetap aman dan masih bisa dilihat.';
  end if;
  if length(v_label) < 1 or length(v_label) > 60 then raise exception 'Isi nama pesanan baru (maksimal 60 huruf)'; end if;
  if p_moves is null or jsonb_typeof(p_moves) <> 'array' or jsonb_array_length(p_moves) = 0 or jsonb_array_length(p_moves) > 200 then
    raise exception 'Pilih barang yang dipisah';
  end if;
  if (select count(*) from public.open_bills o where o.business_id = v_b.business_id and o.status = 'buka') >= 100 then
    raise exception 'Maksimal 100 pesanan terbuka. Selesaikan atau batalkan beberapa dulu.';
  end if;
  for v_el in select e from jsonb_array_elements(p_moves) e loop
    begin v_idx := (v_el->>'index')::int; v_qty := (v_el->>'qty')::numeric;
    exception when others then raise exception 'Data pemisahan tidak valid';
    end;
    if v_idx is null or v_idx < 0 or v_idx >= jsonb_array_length(v_b.items) or v_qty is null or not public.num_ok(v_qty) or v_qty <= 0 or v_qty <> round(v_qty, 3) then
      raise exception 'Data pemisahan tidak valid';
    end if;
    if v_idx = any (v_seen) then raise exception 'Baris yang sama dipilih dua kali'; end if;
    v_seen := v_seen || v_idx;
  end loop;

  v_pos := 0;
  for v_it in select e from jsonb_array_elements(v_b.items) e loop
    select (m->>'qty')::numeric into v_q from jsonb_array_elements(p_moves) m where (m->>'index')::int = v_pos;
    if v_q is null then
      v_rem := v_rem || jsonb_build_array(v_it);
    else
      if v_q > (v_it->>'qty')::numeric then raise exception 'Jumlah yang dipisah melebihi jumlah di pesanan'; end if;
      v_mv := jsonb_set(v_it, '{qty}', to_jsonb(v_q));
      v_moved := v_moved || jsonb_build_array(v_mv);
      if v_q < (v_it->>'qty')::numeric then
        v_rem := v_rem || jsonb_build_array(jsonb_set(v_it, '{qty}', to_jsonb((v_it->>'qty')::numeric - v_q)));
      end if;
    end if;
    v_pos := v_pos + 1;
  end loop;
  if jsonb_array_length(v_rem) = 0 then raise exception 'Sisakan minimal satu barang di pesanan asal'; end if;

  begin
    insert into public.open_bills (id, business_id, label, items, printed, created_by) values (v_new, v_b.business_id, v_label, v_moved, v_moved, v_uid);
  exception when unique_violation then
    raise exception 'Nama % sudah dipakai pesanan terbuka lain', v_label;
  end;
  update public.open_bills set items = v_rem, updated_at = now() where id = p_bill;
  perform public.log_activity(v_b.business_id, 'pesanan_dipisah', jsonb_build_object('dari', v_b.label, 'ke', v_label));
  return v_new;
end $$;

-- Gabung meja: pindahkan seluruh isi satu pesanan ke pesanan lain, lalu tutup pesanan asal.
create function public.merge_open_bills(p_from uuid, p_into uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_a public.open_bills%rowtype; v_b public.open_bills%rowtype;
begin
  if p_from = p_into then raise exception 'Pilih dua pesanan yang berbeda'; end if;
  -- kunci berurutan menurut id agar dua penggabungan bersamaan tidak saling menunggu
  perform 1 from public.open_bills where id in (p_from, p_into) order by id for update;
  select * into v_a from public.open_bills where id = p_from;
  select * into v_b from public.open_bills where id = p_into;
  if v_a.id is null or v_b.id is null or v_uid is null or v_a.business_id <> v_b.business_id or not public.is_member(v_a.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_a.status <> 'buka' or v_b.status <> 'buka' then raise exception 'Hanya pesanan yang masih terbuka yang bisa digabung'; end if;
  if public.biz_access(v_a.business_id) = 'berakhir' then
    raise exception 'Masa langganan berakhir. Perpanjang di menu Lainnya, Langganan. Data Anda tetap aman dan masih bisa dilihat.';
  end if;
  if jsonb_array_length(v_a.items) + jsonb_array_length(v_b.items) > 200 then raise exception 'Gabungan melebihi 200 baris'; end if;
  update public.open_bills set items = v_b.items || v_a.items, printed = v_b.printed || v_a.printed, updated_at = now() where id = p_into;
  update public.open_bills set status = 'batal', updated_at = now() where id = p_from;
  perform public.log_activity(v_a.business_id, 'pesanan_digabung', jsonb_build_object('dari', v_a.label, 'ke', v_b.label));
  return p_into;
end $$;

revoke all on function public.mark_kitchen_printed(uuid), public.split_open_bill(uuid, jsonb, text, uuid), public.merge_open_bills(uuid, uuid) from public, anon;
grant execute on function public.mark_kitchen_printed(uuid), public.split_open_bill(uuid, jsonb, text, uuid), public.merge_open_bills(uuid, uuid) to authenticated;
