-- 0031: Saldo pelanggan (deposit / gift card).
-- Pelanggan menitipkan uang (top-up) lalu memakainya untuk membayar nota. Uang top-up masuk ke kas tetapi BUKAN penjualan:
-- dicatat dengan sumber 'saldo' (tidak masuk laba rugi), dan neraca menghitung saldo pelanggan sebagai kewajiban (titipan).
-- Penjualan baru diakui saat nota dibuat. Memakai saldo = melunasi nota tempo dari saldo (tanpa uang masuk kas lagi).
-- Semua perubahan lewat fungsi; tidak mengubah create_sale, cancel_sale, atau refund_sale_items.
alter table public.cash_entries drop constraint cash_entries_source_check;
alter table public.cash_entries add constraint cash_entries_source_check
  check (source in ('manual','sale','receivable','cancel','purchase','payable','refund','dp','saldo'));

create table public.customer_balance_entries (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  kind        text not null check (kind in ('topup','pakai','batal','tarik')),   -- topup,batal = menambah; pakai,tarik = mengurangi
  amount      numeric(14,2) not null check (public.num_ok(amount) and amount > 0),
  sale_id     uuid references public.sales(id) on delete set null,
  account     text check (account is null or account in ('tunai','bank','ewallet')),
  note        text check (note is null or length(note) <= 300),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index customer_balance_cust_idx on public.customer_balance_entries (customer_id, created_at desc);
create index customer_balance_biz_idx on public.customer_balance_entries (business_id);
create index customer_balance_sale_idx on public.customer_balance_entries (sale_id) where sale_id is not null;
alter table public.customer_balance_entries enable row level security;
create policy customer_balance_select on public.customer_balance_entries for select to authenticated using (public.is_member(business_id));
revoke all on public.customer_balance_entries from public, anon, authenticated;
grant select on public.customer_balance_entries to authenticated;
create trigger a_langganan_guard before insert on public.customer_balance_entries for each row execute function public.trg_langganan_guard();

-- Saldo satu pelanggan (dipakai di dalam fungsi lain; tidak dibuka ke klien)
create function public.saldo_pelanggan_of(p_customer uuid) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(case when e.kind in ('topup','batal') then e.amount else -e.amount end), 0)
    from public.customer_balance_entries e where e.customer_id = p_customer
$$;
revoke all on function public.saldo_pelanggan_of(uuid) from public, anon, authenticated;

create function public.topup_saldo(p_business uuid, p_customer uuid, p_amount numeric, p_account text, p_note text default null) returns numeric
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_name text; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null or not public.is_member(p_business) then raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501'; end if;
  select c.name into v_name from public.customers c where c.id = p_customer and c.business_id = p_business for update;
  if not found then raise exception 'Pelanggan tidak ditemukan'; end if;
  if not public.num_ok(p_amount) or p_amount < 1000 or p_amount > 100000000 then raise exception 'Jumlah top-up harus antara 1.000 dan 100.000.000'; end if;
  p_amount := round(p_amount, 2);
  if p_account is null or p_account not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  insert into public.customer_balance_entries (business_id, customer_id, kind, amount, account, note, created_by)
  values (p_business, p_customer, 'topup', p_amount, p_account, v_note, v_uid);
  insert into public.cash_entries (business_id, kind, account, category, amount, note, source, created_by)
  values (p_business, 'masuk', p_account, 'Top-up saldo', p_amount, 'Saldo ' || v_name, 'saldo', v_uid);
  perform public.log_activity(p_business, 'saldo_topup', jsonb_build_object('pelanggan', v_name, 'jumlah', p_amount, 'akun', p_account));
  return public.saldo_pelanggan_of(p_customer);
end $$;

-- Pakai saldo untuk melunasi (seluruh atau sebagian) nota tempo milik pelanggan itu
create function public.bayar_saldo(p_sale uuid) returns numeric
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_s public.sales%rowtype; v_role public.member_role; v_saldo numeric; v_use numeric; v_name text;
begin
  select * into v_s from public.sales where id = p_sale for update;
  if not found or v_uid is null or not public.is_member(v_s.business_id) then raise exception 'Transaksi tidak ditemukan' using errcode = '42501'; end if;
  select m.role into v_role from public.members m where m.business_id = v_s.business_id and m.user_id = v_uid;
  if v_s.status <> 'tempo' then raise exception 'Transaksi ini tidak punya tagihan'; end if;
  if v_s.customer_id is null then raise exception 'Nota ini tidak punya pelanggan'; end if;
  -- kasir hanya boleh memakai saldo untuk nota yang baru dibuat (mencegah dipakai ke nota lama orang lain)
  if v_role = 'kasir' and v_s.created_at < now() - interval '15 minutes' then
    raise exception 'Saldo untuk nota lama hanya bisa dipakai pemilik atau admin';
  end if;
  select c.name into v_name from public.customers c where c.id = v_s.customer_id for update;
  v_saldo := public.saldo_pelanggan_of(v_s.customer_id);
  if v_saldo <= 0 then raise exception 'Saldo pelanggan kosong'; end if;
  v_use := least(v_saldo, v_s.total - v_s.paid);
  if v_use <= 0 then raise exception 'Transaksi ini tidak punya tagihan'; end if;
  update public.sales set paid = paid + v_use, status = (case when paid + v_use >= total then 'selesai' else 'tempo' end)::public.sale_status
   where id = p_sale;
  insert into public.customer_balance_entries (business_id, customer_id, kind, amount, sale_id, note, created_by)
  values (v_s.business_id, v_s.customer_id, 'pakai', v_use, p_sale, 'Nota ' || v_s.number, v_uid);
  perform public.log_activity(v_s.business_id, 'saldo_pakai', jsonb_build_object('pelanggan', v_name, 'nota', v_s.number, 'jumlah', v_use));
  return v_use;
end $$;

-- Mengembalikan sisa saldo ke pelanggan sebagai uang (pemilik/admin)
create function public.tarik_saldo(p_business uuid, p_customer uuid, p_amount numeric, p_account text, p_note text default null) returns numeric
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_name text; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengembalikan saldo' using errcode = '42501';
  end if;
  select c.name into v_name from public.customers c where c.id = p_customer and c.business_id = p_business for update;
  if not found then raise exception 'Pelanggan tidak ditemukan'; end if;
  if not public.num_ok(p_amount) or p_amount <= 0 then raise exception 'Jumlah harus lebih dari nol'; end if;
  p_amount := round(p_amount, 2);
  if p_amount > public.saldo_pelanggan_of(p_customer) then raise exception 'Jumlah melebihi saldo pelanggan'; end if;
  if p_account is null or p_account not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  insert into public.customer_balance_entries (business_id, customer_id, kind, amount, account, note, created_by)
  values (p_business, p_customer, 'tarik', p_amount, p_account, v_note, v_uid);
  insert into public.cash_entries (business_id, kind, account, category, amount, note, source, created_by)
  values (p_business, 'keluar', p_account, 'Tarik saldo', p_amount, 'Saldo ' || v_name, 'saldo', v_uid);
  perform public.log_activity(p_business, 'saldo_tarik', jsonb_build_object('pelanggan', v_name, 'jumlah', p_amount, 'akun', p_account));
  return public.saldo_pelanggan_of(p_customer);
end $$;

create function public.saldo_pelanggan_list(p_business uuid) returns table (customer_id uuid, saldo numeric)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_member(p_business) then raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501'; end if;
  return query
    select e.customer_id, sum(case when e.kind in ('topup','batal') then e.amount else -e.amount end) as saldo
      from public.customer_balance_entries e where e.business_id = p_business
     group by e.customer_id having sum(case when e.kind in ('topup','batal') then e.amount else -e.amount end) > 0;
end $$;

create function public.saldo_riwayat(p_business uuid, p_customer uuid, p_limit int default 50)
returns table (id uuid, kind text, amount numeric, account text, note text, nota text, email text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_member(p_business) then raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501'; end if;
  return query
    select e.id, e.kind, e.amount, e.account, e.note, s.number, u.email::text, e.created_at
      from public.customer_balance_entries e
      left join public.sales s on s.id = e.sale_id
      left join auth.users u on u.id = e.created_by
     where e.business_id = p_business and e.customer_id = p_customer
     order by e.created_at desc, e.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- Pengaman 1: nota yang dibayar dengan saldo tidak boleh diretur sebagian (retur akan mengeluarkan uang tunai yang tidak pernah masuk)
create function public.trg_sales_saldo_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.paid < old.paid and new.status <> 'batal' and exists (select 1 from public.customer_balance_entries e where e.sale_id = new.id and e.kind = 'pakai') then
    raise exception 'Nota ini dibayar dengan saldo pelanggan, jadi tidak bisa diretur sebagian. Batalkan nota (saldo dikembalikan) lalu buat nota baru.';
  end if;
  return new;
end $$;
create trigger sales_saldo_guard before update of paid on public.sales for each row execute function public.trg_sales_saldo_guard();

-- Pengaman 2: nota dibatalkan → saldo yang terpakai kembali ke pelanggan
create function public.trg_sales_saldo_batal() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_pakai numeric;
begin
  if new.status = 'batal' and old.status <> 'batal' and new.customer_id is not null then
    select coalesce(sum(case when e.kind = 'pakai' then e.amount when e.kind = 'batal' then -e.amount end), 0) into v_pakai
      from public.customer_balance_entries e where e.sale_id = new.id;
    if v_pakai > 0 then
      insert into public.customer_balance_entries (business_id, customer_id, kind, amount, sale_id, note, created_by)
      values (new.business_id, new.customer_id, 'batal', v_pakai, new.id, 'Batal ' || new.number, auth.uid());
    end if;
  end if;
  return new;
end $$;
create trigger sales_saldo_batal after update of status on public.sales for each row execute function public.trg_sales_saldo_batal();

-- Neraca: saldo pelanggan adalah kewajiban (titipan). Selebihnya sama dengan versi 0029.
create or replace function public.rpt_neraca(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_kas jsonb; v_kas_total numeric; v_piutang numeric; v_persediaan numeric; v_hutang numeric; v_dp numeric; v_saldo numeric;
  v_aset numeric; v_kewajiban numeric; v_modal numeric; v_prive numeric;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa melihat neraca' using errcode = '42501';
  end if;
  select coalesce(jsonb_object_agg(a.account, a.bal), '{}'::jsonb), coalesce(sum(a.bal), 0) into v_kas, v_kas_total
    from (select x.account, coalesce(sum(case e.kind when 'masuk' then e.amount else -e.amount end), 0) bal
            from (values ('tunai'), ('bank'), ('ewallet')) x(account)
            left join public.cash_entries e on e.business_id = p_business and e.account = x.account
           group by x.account) a;
  select coalesce(sum(s.total - s.paid), 0) into v_piutang from public.sales s where s.business_id = p_business and s.status = 'tempo';
  select coalesce(sum(round(p.stock * p.cost, 2)), 0) into v_persediaan from public.products p
   where p.business_id = p_business and p.track_stock and p.active and p.stock > 0;
  select coalesce(sum(u.total - u.paid), 0) into v_hutang from public.purchases u where u.business_id = p_business and u.status = 'hutang';
  select coalesce(sum(o.dp_amount), 0) into v_dp from public.orders o where o.business_id = p_business and o.status = 'buka';
  select coalesce(sum(case when e.kind in ('topup','batal') then e.amount else -e.amount end), 0) into v_saldo
    from public.customer_balance_entries e where e.business_id = p_business;
  select coalesce(sum(case when c.kind = 'masuk' and c.category = 'Setoran modal' then c.amount end), 0),
         coalesce(sum(case when c.kind = 'keluar' and c.category = 'Prive' then c.amount end), 0) into v_modal, v_prive
    from public.cash_entries c where c.business_id = p_business and c.source = 'manual';
  v_aset := v_kas_total + v_piutang + v_persediaan;
  v_kewajiban := v_hutang + v_dp + v_saldo;
  return jsonb_build_object(
    'kas', v_kas, 'kas_total', v_kas_total, 'piutang', v_piutang, 'persediaan', v_persediaan, 'total_aset', v_aset,
    'hutang_pemasok', v_hutang, 'uang_muka_pesanan', v_dp, 'saldo_pelanggan', v_saldo, 'total_kewajiban', v_kewajiban,
    'modal_bersih', v_aset - v_kewajiban,
    'modal_disetor', v_modal, 'prive', v_prive, 'laba_ditahan', (v_aset - v_kewajiban) - v_modal + v_prive);
end $$;

revoke all on function public.topup_saldo(uuid, uuid, numeric, text, text) from public, anon;
revoke all on function public.bayar_saldo(uuid) from public, anon;
revoke all on function public.tarik_saldo(uuid, uuid, numeric, text, text) from public, anon;
revoke all on function public.saldo_pelanggan_list(uuid) from public, anon;
revoke all on function public.saldo_riwayat(uuid, uuid, int) from public, anon;
grant execute on function public.topup_saldo(uuid, uuid, numeric, text, text) to authenticated;
grant execute on function public.bayar_saldo(uuid) to authenticated;
grant execute on function public.tarik_saldo(uuid, uuid, numeric, text, text) to authenticated;
grant execute on function public.saldo_pelanggan_list(uuid) to authenticated;
grant execute on function public.saldo_riwayat(uuid, uuid, int) to authenticated;
revoke all on function public.trg_sales_saldo_guard() from public, anon, authenticated;
revoke all on function public.trg_sales_saldo_batal() from public, anon, authenticated;
