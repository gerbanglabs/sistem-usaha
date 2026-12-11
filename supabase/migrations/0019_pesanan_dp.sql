-- 0019: Pesanan dengan uang muka (DP). Tidak mengubah create_sale; pesanan hanya menyimpan daftar barang + DP,
-- lalu saat diselesaikan memanggil create_sale (harga, stok, pajak dihitung server saat itu).
alter table public.cash_entries drop constraint cash_entries_source_check;
alter table public.cash_entries add constraint cash_entries_source_check
  check (source in ('manual','sale','receivable','cancel','purchase','payable','refund','dp'));

create table public.orders (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id) on delete cascade,
  number        text not null,
  customer_id   uuid references public.customers(id) on delete set null,
  customer_name text check (customer_name is null or length(customer_name) <= 80),
  items         jsonb not null,
  est_total     numeric(14,2) not null default 0,
  dp_amount     numeric(14,2) not null default 0 check (dp_amount >= 0 and dp_amount <= 100000000000),
  dp_account    text not null default 'tunai' check (dp_account in ('tunai','bank','ewallet')),
  due_date      date,
  note          text check (note is null or length(note) <= 300),
  status        text not null default 'buka' check (status in ('buka','selesai','batal')),
  sale_id       uuid references public.sales(id) on delete set null,
  closed_note   text,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  closed_at     timestamptz
);
create unique index orders_number_unik on public.orders (business_id, number);
create index orders_biz_idx on public.orders (business_id, status, created_at desc);

create trigger a_langganan_guard before insert on public.orders for each row execute function public.trg_langganan_guard();

alter table public.orders enable row level security;
create policy orders_select on public.orders for select to authenticated using (public.is_member(business_id));
revoke all on public.orders from public, anon, authenticated;
grant select on public.orders to authenticated;

-- Buat pesanan + catat DP ke kas (sumber 'dp', tidak dihitung sebagai omzet)
create function public.create_order(
  p_business uuid, p_customer uuid, p_name text, p_items jsonb, p_due date,
  p_dp numeric, p_account text default 'tunai', p_note text default null, p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_id    uuid := coalesce(p_id, gen_random_uuid());
  v_it    jsonb;
  v_prod  public.products%rowtype;
  v_unit  public.product_units%rowtype;
  v_rows  jsonb := '[]'::jsonb;
  v_est   numeric := 0;
  v_qty   numeric;
  v_price numeric;
  v_num   text;
  v_name  text := nullif(btrim(coalesce(p_name, '')), '');
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
  v_dp    numeric := coalesce(p_dp, 0);
  v_exist uuid;
  v_today date;
begin
  if v_uid is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('order:' || p_business::text));
  select o.id into v_exist from public.orders o where o.id = v_id;
  if found then
    if exists (select 1 from public.orders o where o.id = v_id and o.business_id = p_business) then return v_id; end if;
    raise exception 'Kunci pesanan sudah dipakai';
  end if;
  select (now() at time zone b.timezone)::date into v_today from public.businesses b where b.id = p_business;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Pesanan harus berisi 1 sampai 50 barang';
  end if;
  if v_name is not null and length(v_name) > 80 then raise exception 'Nama pelanggan terlalu panjang'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  if p_customer is not null and not exists (select 1 from public.customers c where c.id = p_customer and c.business_id = p_business) then
    raise exception 'Pelanggan tidak ditemukan';
  end if;
  if p_customer is null and v_name is null then raise exception 'Isi nama pelanggan atau pilih pelanggan'; end if;
  if p_due is not null and p_due < v_today then raise exception 'Tanggal ambil tidak boleh sebelum hari ini'; end if;
  if not public.num_ok(v_dp) or v_dp < 0 or v_dp > 100000000000 then raise exception 'Jumlah DP tidak valid'; end if;
  if p_account is null or p_account not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;

  for v_it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_it) <> 'object' then raise exception 'Data barang tidak valid'; end if;
    begin v_qty := (v_it->>'qty')::numeric; exception when others then raise exception 'Jumlah barang tidak valid'; end;
    if not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000 or v_qty <> round(v_qty, 3) then raise exception 'Jumlah barang tidak valid'; end if;
    select * into v_prod from public.products p
     where p.id = (v_it->>'product_id')::uuid and p.business_id = p_business and p.active and not p.bahan;
    if not found then raise exception 'Barang tidak ditemukan atau tidak dijual'; end if;
    v_price := v_prod.price;
    if nullif(v_it->>'unit_id', '') is not null then
      select * into v_unit from public.product_units u
       where u.id = (v_it->>'unit_id')::uuid and u.product_id = v_prod.id and u.business_id = p_business and u.active;
      if not found then raise exception 'Satuan barang tidak ditemukan'; end if;
      v_price := v_unit.price;
    end if;
    v_est := v_est + round(v_price * v_qty, 2);
    v_rows := v_rows || jsonb_build_object(
      'product_id', v_prod.id, 'name', v_prod.name, 'qty', v_qty,
      'note', nullif(left(btrim(coalesce(v_it->>'note', '')), 120), ''),
      'unit_id', nullif(v_it->>'unit_id', ''), 'unit_name', case when nullif(v_it->>'unit_id','') is not null then v_unit.name end,
      'options', coalesce(v_it->'options', '[]'::jsonb), 'price', v_price);
  end loop;

  v_num := 'PSN-' || lpad(((select count(*) from public.orders o where o.business_id = p_business) + 1)::text, 5, '0');
  insert into public.orders (id, business_id, number, customer_id, customer_name, items, est_total, dp_amount, dp_account, due_date, note, created_by)
  values (v_id, p_business, v_num, p_customer, v_name, v_rows, v_est, v_dp, p_account, p_due, v_note, v_uid);

  if v_dp > 0 then
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (p_business, 'masuk', p_account, 'Uang muka pesanan', v_dp, 'DP ' || v_num, 'dp', v_id, v_uid);
  end if;
  perform public.log_activity(p_business, 'pesanan_dibuat', jsonb_build_object('nomor', v_num, 'dp', v_dp, 'perkiraan', v_est));
  return v_id;
end $$;
revoke all on function public.create_order(uuid, uuid, text, jsonb, date, numeric, text, text, uuid) from public, anon;
grant execute on function public.create_order(uuid, uuid, text, jsonb, date, numeric, text, text, uuid) to authenticated;

-- Tambah DP susulan pada pesanan yang masih terbuka
create function public.add_order_dp(p_order uuid, p_amount numeric, p_account text default 'tunai') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_o   public.orders%rowtype;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or v_uid is null or not public.is_member(v_o.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_o.status <> 'buka' then raise exception 'Pesanan sudah ditutup'; end if;
  if not public.num_ok(p_amount) or p_amount <= 0 or p_amount > 100000000000 then raise exception 'Jumlah DP tidak valid'; end if;
  if p_account is null or p_account not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if v_o.dp_amount > 0 and v_o.dp_account <> p_account then
    raise exception 'DP susulan harus lewat akun yang sama dengan DP awal (%)', v_o.dp_account;
  end if;
  update public.orders set dp_amount = dp_amount + p_amount, dp_account = p_account where id = p_order;
  insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
  values (v_o.business_id, 'masuk', p_account, 'Uang muka pesanan', p_amount, 'DP ' || v_o.number, 'dp', p_order, v_uid);
  perform public.log_activity(v_o.business_id, 'pesanan_dp_tambah', jsonb_build_object('nomor', v_o.number, 'jumlah', p_amount));
end $$;
revoke all on function public.add_order_dp(uuid, numeric, text) from public, anon;
grant execute on function public.add_order_dp(uuid, numeric, text) to authenticated;

-- Batalkan pesanan. DP dikembalikan ke pelanggan, atau dianggap hangus (jadi pendapatan lain)
create function public.cancel_order(p_order uuid, p_refund boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_o   public.orders%rowtype;
  v_why text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or v_uid is null or not public.is_member(v_o.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_o.status <> 'buka' then raise exception 'Pesanan sudah ditutup'; end if;
  if v_why is not null and length(v_why) > 200 then raise exception 'Alasan terlalu panjang'; end if;
  if v_o.dp_amount > 0 then
    if p_refund is null then raise exception 'Pilih: DP dikembalikan atau hangus'; end if;
    -- DP hangus = pendapatan, hanya boleh pemilik/admin; kasir hanya boleh mengembalikan
    if not p_refund and not public.has_role(v_o.business_id, array['owner','admin']::public.member_role[]) then
      raise exception 'Hanya pemilik atau admin yang bisa menetapkan DP hangus' using errcode = '42501';
    end if;
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (v_o.business_id, 'keluar', v_o.dp_account,
            case when p_refund then 'Uang muka dikembalikan' else 'Uang muka dipindah' end,
            v_o.dp_amount, 'DP ' || v_o.number, 'dp', p_order, v_uid);
    if not p_refund then
      insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
      values (v_o.business_id, 'masuk', v_o.dp_account, 'Penjualan lain', v_o.dp_amount, 'DP hangus ' || v_o.number, 'manual', p_order, v_uid);
    end if;
  end if;
  update public.orders set status = 'batal', closed_at = now(),
         closed_note = case when v_o.dp_amount > 0 then (case when p_refund then 'DP dikembalikan' else 'DP hangus' end) end
           || coalesce(' - ' || v_why, '')
   where id = p_order;
  perform public.log_activity(v_o.business_id, 'pesanan_dibatalkan_dp', jsonb_build_object(
    'nomor', v_o.number, 'dp', v_o.dp_amount, 'dikembalikan', coalesce(p_refund, false), 'alasan', v_why));
end $$;
revoke all on function public.cancel_order(uuid, boolean, text) from public, anon;
grant execute on function public.cancel_order(uuid, boolean, text) to authenticated;

-- Selesaikan pesanan: buat nota lewat create_sale. DP dihitung sebagai pembayaran di nota,
-- sisanya dibayar dengan cara yang dipilih. Total dihitung server (uji coba di subtransaksi lalu dibatalkan).
create function public.complete_order(
  p_order uuid, p_method public.pay_method, p_received numeric default null,
  p_discount numeric default 0, p_note text default null, p_sale_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid    uuid := auth.uid();
  v_o      public.orders%rowtype;
  v_items  jsonb;
  v_probe  uuid := gen_random_uuid();
  v_sale   uuid := coalesce(p_sale_id, gen_random_uuid());
  v_total  numeric;
  v_dpm    text;
  v_used   numeric;
  v_rest   numeric;
  v_pay    jsonb := '[]'::jsonb;
  v_big    constant numeric := 99999999999;
  v_recv   numeric;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or v_uid is null or not public.is_member(v_o.business_id) then
    raise exception 'Pesanan tidak ditemukan' using errcode = '42501';
  end if;
  if v_o.status <> 'buka' then
    if v_o.status = 'selesai' and v_o.sale_id is not null and p_sale_id is not null and v_o.sale_id = p_sale_id then
      return jsonb_build_object('sale_id', v_o.sale_id, 'ulang', true);
    end if;
    raise exception 'Pesanan sudah ditutup';
  end if;
  if p_method = 'tempo' then raise exception 'Pesanan DP dilunasi dengan tunai, transfer, atau QRIS'; end if;
  if p_received is not null and (not public.num_ok(p_received) or p_received < 0 or p_received > v_big) then raise exception 'Uang diterima tidak valid'; end if;

  select jsonb_agg(jsonb_build_object('product_id', e->>'product_id', 'qty', (e->>'qty')::numeric, 'note', e->>'note',
                                      'unit_id', e->>'unit_id', 'options', coalesce(e->'options', '[]'::jsonb)))
    into v_items from jsonb_array_elements(v_o.items) e;

  v_dpm := case v_o.dp_account when 'bank' then 'transfer' when 'ewallet' then 'qris' else 'tunai' end;

  -- 1) uji coba: hitung total persis seperti nota asli, lalu batalkan semua perubahannya
  begin
    perform public.create_sale(v_o.business_id, v_items, 'tunai', 0, v_o.customer_id, coalesce(p_discount, 0), null, null, v_probe,
                               jsonb_build_array(jsonb_build_object('method', 'tunai', 'amount', v_big)), null);
    select s.total into v_total from public.sales s where s.id = v_probe;
    raise exception using errcode = 'P0001', message = '__probe__';
  exception when others then
    if sqlerrm <> '__probe__' then raise; end if;
  end;
  if v_total is null then raise exception 'Gagal menghitung total pesanan'; end if;

  -- 2) pembayaran sebenarnya: DP dulu (maksimal sebesar total), sisanya cara yang dipilih
  v_used := least(v_o.dp_amount, v_total);
  v_rest := v_total - v_used;
  if v_used > 0 then v_pay := v_pay || jsonb_build_object('method', v_dpm, 'amount', v_used); end if;
  if v_rest > 0 then
    v_recv := case when p_method = 'tunai' then coalesce(p_received, v_rest) else v_rest end;
    if v_recv < v_rest then raise exception 'Uang diterima kurang dari sisa tagihan'; end if;
    v_pay := v_pay || jsonb_build_object('method', p_method::text, 'amount', v_recv);
  end if;

  v_sale := public.create_sale(v_o.business_id, v_items, p_method, 0, v_o.customer_id, coalesce(p_discount, 0), null,
                               coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Pesanan ' || v_o.number), v_sale, v_pay, null);

  -- DP yang sudah masuk kas lebih dulu dipindahkan keluar, karena nota di atas mencatat pembayaran penuh ke kas
  if v_o.dp_amount > 0 then
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (v_o.business_id, 'keluar', v_o.dp_account, 'Uang muka dipakai', v_o.dp_amount, 'DP ' || v_o.number || ' masuk nota', 'dp', p_order, v_uid);
  end if;

  update public.orders set status = 'selesai', sale_id = v_sale, closed_at = now() where id = p_order;
  perform public.log_activity(v_o.business_id, 'pesanan_selesai', jsonb_build_object('nomor', v_o.number, 'total', v_total, 'dp', v_o.dp_amount));
  return jsonb_build_object('sale_id', v_sale, 'total', v_total, 'dp_dipakai', v_used, 'sisa_bayar', v_rest,
                            'kembalikan_ke_pelanggan', greatest(v_o.dp_amount - v_total, 0));
end $$;
revoke all on function public.complete_order(uuid, public.pay_method, numeric, numeric, text, uuid) from public, anon;
grant execute on function public.complete_order(uuid, public.pay_method, numeric, numeric, text, uuid) to authenticated;
