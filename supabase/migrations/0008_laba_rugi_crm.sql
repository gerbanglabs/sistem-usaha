-- 0008: laba rugi sederhana dan CRM mini (statistik pelanggan, poin loyalitas). Jalankan SETELAH 0001-0007.

----------------------------------------------------------------------------------------------
-- Laba rugi sederhana (hanya pemilik/admin karena memuat harga modal)
-- Pendapatan = penjualan bersih (nota sudah memuat retur) + pemasukan manual kategori 'Penjualan lain'
-- HPP        = modal barang terjual (nota)
-- Biaya      = uang keluar manual, kecuali 'Belanja bahan' (sudah terhitung lewat HPP/pembelian)
-- Tidak dihitung: setoran modal, pinjaman, pembelian stok, pembayaran hutang, retur (sudah di nota).
----------------------------------------------------------------------------------------------
create function public.rpt_profit_loss(p_business uuid, p_period text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_from timestamptz; v_to timestamptz;
  v_omzet numeric; v_hpp numeric; v_lain numeric; v_biaya jsonb; v_total_biaya numeric; v_bahan numeric;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa melihat laba rugi' using errcode = '42501';
  end if;
  select pb.from_ts, pb.to_ts into v_from, v_to from public.period_bounds(p_business, p_period) pb;

  select coalesce(sum(s.total), 0), coalesce(sum(s.cost_total), 0) into v_omzet, v_hpp
    from public.sales s
   where s.business_id = p_business and s.status <> 'batal' and s.created_at >= v_from and s.created_at < v_to;

  select coalesce(sum(c.amount), 0) into v_lain
    from public.cash_entries c
   where c.business_id = p_business and c.kind = 'masuk' and c.source = 'manual' and c.category = 'Penjualan lain'
     and c.created_at >= v_from and c.created_at < v_to;

  select coalesce(jsonb_agg(jsonb_build_object('kategori', k, 'jumlah', j) order by j desc), '[]'::jsonb), coalesce(sum(j), 0)
    into v_biaya, v_total_biaya
    from (select c.category as k, sum(c.amount) as j from public.cash_entries c
           where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category <> 'Belanja bahan'
             and c.created_at >= v_from and c.created_at < v_to
           group by c.category) x;

  select coalesce(sum(c.amount), 0) into v_bahan
    from public.cash_entries c
   where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category = 'Belanja bahan'
     and c.created_at >= v_from and c.created_at < v_to;

  return jsonb_build_object(
    'omzet', v_omzet, 'pendapatan_lain', v_lain, 'hpp', v_hpp,
    'laba_kotor', v_omzet + v_lain - v_hpp,
    'biaya', v_biaya, 'total_biaya', v_total_biaya,
    'laba_bersih', v_omzet + v_lain - v_hpp - v_total_biaya,
    'belanja_bahan_tidak_dihitung', v_bahan);
end $$;
revoke all on function public.rpt_profit_loss(uuid, text) from public, anon;
grant execute on function public.rpt_profit_loss(uuid, text) to authenticated;

----------------------------------------------------------------------------------------------
-- CRM mini: statistik pelanggan + poin loyalitas
-- Poin didapat = lantai(belanja bersih / loyalty_rupiah). Dihitung dari nota, jadi retur dan
-- pembatalan otomatis ikut mengurangi poin. Poin dipakai dicatat di loyalty_redemptions.
----------------------------------------------------------------------------------------------
alter table public.businesses
  add column loyalty_rupiah numeric(14,2) not null default 0
  check (loyalty_rupiah = 0 or (public.num_ok(loyalty_rupiah) and loyalty_rupiah between 1000 and 100000000));
grant update (loyalty_rupiah) on public.businesses to authenticated;

create index sales_customer_idx on public.sales (business_id, customer_id) where customer_id is not null;

create table public.loyalty_redemptions (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  points      integer not null check (points > 0 and points <= 1000000),
  note        text check (note is null or length(note) <= 200),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index loyalty_redemptions_cust_idx on public.loyalty_redemptions (customer_id);
alter table public.loyalty_redemptions enable row level security;
create policy loyalty_select on public.loyalty_redemptions for select to authenticated using (public.is_member(business_id));
create trigger loyalty_ro before update or delete on public.loyalty_redemptions for each row execute function public.trg_append_only_usaha();
create trigger a_langganan_guard before insert on public.loyalty_redemptions for each row execute function public.trg_langganan_guard();
revoke all on public.loyalty_redemptions from public, anon, authenticated;
grant select on public.loyalty_redemptions to authenticated;

create function public.customer_stats(p_business uuid, p_customer uuid default null)
returns table (customer_id uuid, trx bigint, spent numeric, last_at timestamptz, points_earned bigint, points_used bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rp numeric;
begin
  if auth.uid() is null or not public.is_member(p_business) then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  select b.loyalty_rupiah into v_rp from public.businesses b where b.id = p_business;
  return query
    with s as (
      select x.customer_id as cid, count(*) as trx, sum(x.total) as spent, max(x.created_at) as last_at
        from public.sales x
       where x.business_id = p_business and x.customer_id is not null and x.status <> 'batal'
         and (p_customer is null or x.customer_id = p_customer)
       group by x.customer_id),
    r as (
      select y.customer_id as cid, sum(y.points) as used
        from public.loyalty_redemptions y
       where y.business_id = p_business and (p_customer is null or y.customer_id = p_customer)
       group by y.customer_id)
    select c.id, coalesce(s.trx, 0), coalesce(s.spent, 0), s.last_at,
           case when v_rp > 0 then floor(coalesce(s.spent, 0) / v_rp)::bigint else 0 end,
           coalesce(r.used, 0)::bigint
      from public.customers c
      left join s on s.cid = c.id
      left join r on r.cid = c.id
     where c.business_id = p_business and (p_customer is null or c.id = p_customer);
end $$;
revoke all on function public.customer_stats(uuid, uuid) from public, anon;
grant execute on function public.customer_stats(uuid, uuid) to authenticated;

create function public.redeem_points(p_customer uuid, p_points integer, p_note text default null, p_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_biz uuid; v_rp numeric; v_earned bigint; v_used bigint; v_left bigint; v_prev jsonb;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select c.business_id into v_biz from public.customers c where c.id = p_customer for update;
  if not found or v_uid is null or not public.is_member(v_biz) then
    raise exception 'Pelanggan tidak ditemukan' using errcode = '42501';
  end if;
  if p_id is not null then
    select jsonb_build_object('id', l.id, 'sisa', null, 'ulang', true) into v_prev from public.loyalty_redemptions l where l.id = p_id and l.customer_id = p_customer;
    if found then return v_prev; end if;
  end if;
  if p_points is null or p_points < 1 or p_points > 1000000 then raise exception 'Jumlah poin tidak valid'; end if;
  if v_note is not null and length(v_note) > 200 then raise exception 'Catatan terlalu panjang (maksimal 200 huruf)'; end if;
  select b.loyalty_rupiah into v_rp from public.businesses b where b.id = v_biz;
  if v_rp <= 0 then raise exception 'Poin loyalitas belum diaktifkan di Pengaturan'; end if;
  select floor(coalesce(sum(x.total), 0) / v_rp) into v_earned
    from public.sales x where x.business_id = v_biz and x.customer_id = p_customer and x.status <> 'batal';
  select coalesce(sum(l.points), 0) into v_used from public.loyalty_redemptions l where l.customer_id = p_customer;
  v_left := v_earned - v_used;
  if p_points > v_left then raise exception 'Poin tidak cukup. Sisa % poin', v_left; end if;
  insert into public.loyalty_redemptions (id, business_id, customer_id, points, note, created_by)
  values (coalesce(p_id, gen_random_uuid()), v_biz, p_customer, p_points, v_note, v_uid);
  perform public.log_activity(v_biz, 'poin_dipakai', jsonb_build_object('pelanggan', (select name from public.customers where id = p_customer), 'poin', p_points));
  return jsonb_build_object('sisa', v_left - p_points, 'ulang', false);
end $$;
revoke all on function public.redeem_points(uuid, integer, text, uuid) from public, anon;
grant execute on function public.redeem_points(uuid, integer, text, uuid) to authenticated;
