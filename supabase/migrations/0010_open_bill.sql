-- 0010: pesanan terbuka (open bill). Simpan pesanan per meja atau nama, tambah item, bayar belakangan.
-- Jalankan SETELAH 0001-0009. Stok belum dikurangi sampai pesanan dibayar.

create table public.open_bills (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  label       text not null check (length(btrim(label)) between 1 and 60),
  items       jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 200),
  status      text not null default 'buka' check (status in ('buka', 'selesai', 'batal')),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  sale_id     uuid references public.sales(id) on delete set null
);
create unique index open_bills_label_idx on public.open_bills (business_id, lower(btrim(label))) where status = 'buka';
create index open_bills_biz_idx on public.open_bills (business_id, status);
alter table public.open_bills enable row level security;
create policy open_bills_select on public.open_bills for select to authenticated using (public.is_member(business_id));
create trigger a_langganan_guard before insert on public.open_bills for each row execute function public.trg_langganan_guard();
revoke all on public.open_bills from public, anon, authenticated;
grant select on public.open_bills to authenticated;

-- Simpan (baru atau ubah) pesanan terbuka. Isi dicek ke produk usaha ini; harga TIDAK disimpan,
-- harga diambil saat dibayar.
create function public.save_open_bill(p_business uuid, p_id uuid, p_label text, p_items jsonb)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_label text := btrim(coalesce(p_label, ''));
  v_id    uuid := coalesce(p_id, gen_random_uuid());
  v_it    jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_qty   numeric;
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
    v_clean := v_clean || jsonb_build_object('product_id', v_it->>'product_id', 'qty', v_qty, 'note', v_note);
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

-- Batalkan pesanan terbuka: pemilik/admin, atau kasir yang membuatnya. Belum ada stok/kas yang berubah.
create function public.cancel_open_bill(p_bill uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_b public.open_bills%rowtype;
begin
  select * into v_b from public.open_bills where id = p_bill for update;
  if not found or v_uid is null or not public.is_member(v_b.business_id)
     or not (public.has_role(v_b.business_id, array['owner','admin']::public.member_role[]) or v_b.created_by = v_uid) then
    raise exception 'Pesanan tidak ditemukan atau Anda tidak berhak membatalkannya' using errcode = '42501';
  end if;
  if v_b.status <> 'buka' then raise exception 'Pesanan ini sudah ditutup'; end if;
  update public.open_bills set status = 'batal', updated_at = now() where id = p_bill;
  perform public.log_activity(v_b.business_id, 'pesanan_dibatalkan', jsonb_build_object('nama', v_b.label));
end $$;
revoke all on function public.cancel_open_bill(uuid) from public, anon;
grant execute on function public.cancel_open_bill(uuid) to authenticated;

-- Bayar pesanan terbuka: isi diambil dari database (bukan dari klien), lalu dibuat nota lewat create_sale
-- dalam satu transaksi. Kunci p_id membuat kiriman ulang tidak menggandakan nota.
create function public.pay_open_bill(
  p_bill uuid, p_method public.pay_method, p_paid numeric default 0, p_customer uuid default null,
  p_discount numeric default 0, p_due date default null, p_note text default null,
  p_id uuid default null, p_payments jsonb default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_b public.open_bills%rowtype; v_sale uuid;
begin
  select * into v_b from public.open_bills where id = p_bill for update;
  if not found or v_uid is null or not public.is_member(v_b.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_b.status = 'selesai' and p_id is not null and v_b.sale_id = p_id then return v_b.sale_id; end if;  -- kiriman ulang
  if v_b.status <> 'buka' then raise exception 'Pesanan ini sudah dibayar atau dibatalkan'; end if;
  v_sale := public.create_sale(v_b.business_id, v_b.items, p_method, p_paid, p_customer, p_discount, p_due,
                               coalesce(p_note, 'Pesanan ' || v_b.label), coalesce(p_id, gen_random_uuid()), p_payments);
  update public.open_bills set status = 'selesai', sale_id = v_sale, updated_at = now() where id = p_bill;
  return v_sale;
end $$;
revoke all on function public.pay_open_bill(uuid, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) from public, anon;
grant execute on function public.pay_open_bill(uuid, public.pay_method, numeric, uuid, numeric, date, text, uuid, jsonb) to authenticated;
