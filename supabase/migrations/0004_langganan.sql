-- 0004: langganan (masa coba, paket, batas, pembayaran lynk.id, admin platform).
-- Jalankan SETELAH 0001-0003. Semua penegakan di database, bukan di tampilan.

----------------------------------------------------------------------------------------------
-- Paket dan batas
----------------------------------------------------------------------------------------------
create table public.plans (
  code      text primary key check (code ~ '^[a-z0-9_]{3,30}$'),
  tier      text not null check (tier in ('usaha','bisnis')),
  name      text not null check (length(name) between 1 and 60),
  price     numeric(14,2) not null check (price > 0 and price <= 100000000),
  days      int not null check (days between 1 and 1100),
  lynk_url  text check (lynk_url is null or (length(lynk_url) <= 300 and lynk_url ~ '^https://')),
  active    boolean not null default true,
  sort      int not null default 0
);
-- satu harga hanya boleh milik satu paket aktif: pencocokan pembayaran otomatis memakai nominal
create unique index plans_price_active_uq on public.plans (price) where active;

create table public.plan_limits (
  tier         text primary key check (tier in ('trial','usaha','bisnis')),
  max_products int not null check (max_products > 0),
  max_members  int not null check (max_members > 0)
);
alter table public.plans enable row level security;
alter table public.plan_limits enable row level security;
insert into public.plan_limits values ('trial', 5000, 10), ('usaha', 1000, 3), ('bisnis', 5000, 10);

insert into public.plans (code, tier, name, price, days, sort) values
  ('usaha_bulan',  'usaha',  'Usaha 1 bulan',   49000,  30, 1),
  ('usaha_tahun',  'usaha',  'Usaha 1 tahun',   490000, 365, 2),
  ('bisnis_bulan', 'bisnis', 'Bisnis 1 bulan',  99000,  30, 3),
  ('bisnis_tahun', 'bisnis', 'Bisnis 1 tahun',  990000, 365, 4);

alter table public.businesses
  add column trial_ends timestamptz not null default (now() + interval '14 days'),
  add column paid_until timestamptz,
  add column plan_tier  text not null default 'trial' check (plan_tier in ('trial','usaha','bisnis')),
  add column plan_code  text references public.plans(code);

-- Masa coba hanya untuk usaha pertama tiap akun (mencegah buat usaha baru terus demi coba gratis)
create function public.trg_businesses_trial() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.paid_until := null; new.plan_tier := 'trial'; new.plan_code := null;
  if auth.uid() is not null and exists (select 1 from public.members m where m.user_id = auth.uid() and m.role = 'owner') then
    new.trial_ends := now();
  else
    new.trial_ends := now() + interval '14 days';
  end if;
  return new;
end $$;
create trigger businesses_trial before insert on public.businesses
  for each row execute function public.trg_businesses_trial();

-- Klien tidak boleh mengubah kolom langganan (hak update sudah dibatasi per kolom di 0002); ulangi agar jelas
revoke update (trial_ends, paid_until, plan_tier, plan_code) on public.businesses from authenticated;

----------------------------------------------------------------------------------------------
-- Status dan batas efektif
----------------------------------------------------------------------------------------------
create function public.biz_access(p_business uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when b.paid_until is not null and b.paid_until > now() then b.plan_tier
    when b.trial_ends > now() then 'trial'
    else 'berakhir' end
  from public.businesses b where b.id = p_business;
$$;

create function public.trg_langganan_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.biz_access(new.business_id) = 'berakhir' then
    raise exception 'Masa langganan berakhir. Perpanjang di menu Lainnya, Langganan. Data Anda tetap aman dan masih bisa dilihat.';
  end if;
  return new;
end $$;
create trigger a_langganan_guard before insert on public.sales          for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.cash_entries   for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.stock_movements for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.purchases      for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.products       for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.customers      for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.cash_sessions  for each row execute function public.trg_langganan_guard();
create trigger a_langganan_guard before insert on public.invites        for each row execute function public.trg_langganan_guard();

create function public.trg_batas_paket() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_acc text; v_max int; v_n bigint;
begin
  v_acc := public.biz_access(new.business_id);
  if v_acc is null or v_acc = 'berakhir' then return new; end if; -- sudah ditangani guard / usaha baru
  select case tg_table_name when 'products' then l.max_products else l.max_members end into v_max
    from public.plan_limits l where l.tier = v_acc;
  if tg_table_name = 'products' then
    select count(*) into v_n from public.products where business_id = new.business_id;
    if v_n >= v_max then raise exception 'Batas % produk untuk paket ini sudah tercapai. Naikkan paket di Lainnya, Langganan.', v_max; end if;
  elsif tg_table_name = 'members' then
    if new.role = 'owner' then return new; end if;
    select count(*) into v_n from public.members where business_id = new.business_id;
    if v_n >= v_max then raise exception 'Batas % anggota tim untuk paket ini sudah tercapai. Naikkan paket di Lainnya, Langganan.', v_max; end if;
  else -- invites: anggota + undangan yang masih berlaku
    select (select count(*) from public.members where business_id = new.business_id)
         + (select count(*) from public.invites i where i.business_id = new.business_id
              and i.used_at is null and i.revoked_at is null and i.expires_at > now())
      into v_n;
    if v_n >= v_max then raise exception 'Batas % anggota tim untuk paket ini sudah tercapai. Naikkan paket di Lainnya, Langganan.', v_max; end if;
  end if;
  return new;
end $$;
create trigger b_batas_paket before insert on public.products for each row execute function public.trg_batas_paket();
create trigger b_batas_paket before insert on public.members  for each row execute function public.trg_batas_paket();
create trigger b_batas_paket before insert on public.invites  for each row execute function public.trg_batas_paket();

----------------------------------------------------------------------------------------------
-- Pembayaran, pengaturan platform, admin
----------------------------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;

create table public.platform_settings (
  key   text primary key check (length(key) <= 60),
  value text not null check (length(value) <= 500)
);
alter table public.platform_settings enable row level security;

create table public.sub_payments (
  id          uuid primary key default gen_random_uuid(),
  source      text not null check (source in ('lynk','manual')),
  ref         text check (ref is null or length(ref) <= 120),
  business_id uuid references public.businesses(id) on delete set null,
  plan_code   text references public.plans(code),
  payer_email text check (payer_email is null or length(payer_email) <= 200),
  amount      numeric(14,2) not null default 0 check (amount >= 0 and amount <= 1000000000),
  status      text not null check (status in ('applied','pending','ignored')),
  note        text check (note is null or length(note) <= 300),
  raw         jsonb,
  created_at  timestamptz not null default now(),
  decided_by  uuid references auth.users(id) on delete set null,
  decided_at  timestamptz
);
create unique index sub_payments_ref_uq on public.sub_payments (source, ref) where ref is not null;
create index sub_payments_biz_idx on public.sub_payments (business_id, created_at desc);
create index sub_payments_status_idx on public.sub_payments (status, created_at desc);
alter table public.sub_payments enable row level security;

create table public.admin_audit (
  id bigserial primary key,
  admin_id uuid references auth.users(id) on delete set null,
  action text not null check (length(action) <= 60),
  detail jsonb,
  created_at timestamptz not null default now()
);
alter table public.admin_audit enable row level security;
create function public.trg_append_only() returns trigger language plpgsql as $$
begin raise exception 'Data ini tidak bisa diubah atau dihapus'; end $$;
create trigger admin_audit_ro before update or delete on public.admin_audit for each row execute function public.trg_append_only();

create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid()));
$$;

-- Menerapkan paket ke usaha (internal). Perpanjangan dihitung dari sisa waktu berbayar bila masih ada.
create function public.apply_plan(p_business uuid, p_plan text) returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_plan public.plans; v_until timestamptz;
begin
  select * into v_plan from public.plans where code = p_plan;
  if not found then raise exception 'Paket tidak ditemukan'; end if;
  update public.businesses b
     set paid_until = greatest(now(), coalesce(b.paid_until, now())) + make_interval(days => v_plan.days),
         plan_tier = v_plan.tier, plan_code = v_plan.code
   where b.id = p_business
   returning b.paid_until into v_until;
  if v_until is null then raise exception 'Usaha tidak ditemukan'; end if;
  return v_until;
end $$;

-- Pintu masuk webhook lynk.id. Dipanggil route server dengan token rahasia; hash token ada di platform_settings.
create function public.lynk_payment(p_secret text, p_ref text, p_email text, p_amount numeric, p_status text, p_raw jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_hash  text;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_uid   uuid; v_biz uuid; v_n int; v_plan public.plans;
  v_st    text := lower(btrim(coalesce(p_status, '')));
  v_ref   text := nullif(btrim(coalesce(p_ref, '')), '');
  v_id    uuid; v_state text; v_note text;
begin
  select value into v_hash from public.platform_settings where key = 'webhook_hash';
  if v_hash is null or p_secret is null or length(p_secret) < 16
     or encode(sha256(convert_to(p_secret, 'UTF8')), 'hex') <> v_hash then
    raise exception 'Tidak diizinkan' using errcode = '42501';
  end if;
  if p_amount is null or not public.num_ok(p_amount) or p_amount < 0 or p_amount > 1000000000 then p_amount := 0; end if;

  -- sudah pernah diterima: jawab hasil sebelumnya (idempoten, tidak mengaktifkan dua kali)
  if v_ref is not null then
    select id, status into v_id, v_state from public.sub_payments where source = 'lynk' and ref = v_ref;
    if found then return jsonb_build_object('status', v_state, 'ulang', true); end if;
  end if;

  if v_st ~ '(fail|cancel|expire|refund|gagal|batal|kedaluwarsa|pending|menunggu|unpaid)' then
    v_state := 'ignored'; v_note := 'Status bukan pembayaran berhasil: ' || left(v_st, 40);
  elsif v_ref is null then
    v_state := 'pending'; v_note := 'Tanpa nomor referensi, perlu dicek manual';
  elsif v_st !~ '(paid|success|settle|berhasil|complete|selesai|received|capture|lunas)' then
    v_state := 'pending'; v_note := 'Status tidak dikenal, perlu dicek manual';
  else
    select u.id into v_uid from auth.users u where lower(u.email) = v_email limit 1;
    select count(*) into v_n from public.plans where active and price = p_amount;
    if v_uid is null then v_state := 'pending'; v_note := 'Email pembeli tidak cocok dengan akun mana pun';
    elsif v_n <> 1 then v_state := 'pending'; v_note := 'Nominal tidak cocok dengan satu paket';
    else
      select count(*) into v_n from public.members where user_id = v_uid and role = 'owner';
      if v_n <> 1 then v_state := 'pending'; v_note := 'Akun punya ' || v_n || ' usaha, pilih usaha secara manual';
      else
        select business_id into v_biz from public.members where user_id = v_uid and role = 'owner';
        select * into v_plan from public.plans where active and price = p_amount;
        v_state := 'applied';
      end if;
    end if;
  end if;

  insert into public.sub_payments (source, ref, business_id, plan_code, payer_email, amount, status, note, raw, decided_at)
  values ('lynk', v_ref, case when v_state = 'applied' then v_biz end, case when v_state = 'applied' then v_plan.code end,
          nullif(left(v_email, 200), ''), p_amount, v_state, v_note, p_raw, case when v_state = 'applied' then now() end)
  returning id into v_id;
  if v_state = 'applied' then perform public.apply_plan(v_biz, v_plan.code); end if;
  return jsonb_build_object('status', v_state);
end $$;

----------------------------------------------------------------------------------------------
-- RPC untuk pemilik/anggota
----------------------------------------------------------------------------------------------
create function public.my_subscription(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.businesses; v_acc text; v_lim public.plan_limits; v_until timestamptz;
begin
  if not public.is_member(p_business) then raise exception 'Usaha tidak ditemukan'; end if;
  select * into b from public.businesses where id = p_business;
  v_acc := public.biz_access(p_business);
  select * into v_lim from public.plan_limits where tier = case when v_acc = 'berakhir' then 'trial' else v_acc end;
  v_until := case when v_acc = 'trial' then b.trial_ends when v_acc = 'berakhir' then greatest(b.trial_ends, coalesce(b.paid_until, b.trial_ends)) else b.paid_until end;
  return jsonb_build_object(
    'status', case v_acc when 'trial' then 'coba' when 'berakhir' then 'berakhir' else 'aktif' end,
    'tier', case when v_acc = 'berakhir' then null else v_acc end,
    'sampai', v_until,
    'sisa_hari', greatest(0, ceil(extract(epoch from (v_until - now())) / 86400))::int,
    'maks_produk', v_lim.max_products, 'maks_anggota', v_lim.max_members,
    'produk', (select count(*) from public.products where business_id = p_business),
    'anggota', (select count(*) from public.members where business_id = p_business));
end $$;

create function public.list_plans() returns table (code text, tier text, name text, price numeric, days int, lynk_url text, max_products int, max_members int)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.code, p.tier, p.name, p.price, p.days, p.lynk_url, l.max_products, l.max_members from public.plans p
  join public.plan_limits l on l.tier = p.tier
  where p.active and auth.uid() is not null order by p.sort;
$$;

-- Daftar harga untuk halaman depan (tanpa login). Hanya nama, harga, dan masa berlaku; tautan bayar tidak ikut.
create function public.public_plans() returns table (code text, tier text, name text, price numeric, days int, max_products int, max_members int)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.code, p.tier, p.name, p.price, p.days, l.max_products, l.max_members from public.plans p
  join public.plan_limits l on l.tier = p.tier where p.active order by p.sort;
$$;

create function public.my_payments(p_business uuid) returns table (created_at timestamptz, plan_name text, amount numeric, status text, source text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_role(p_business, array['owner']::public.member_role[]) then raise exception 'Hanya pemilik'; end if;
  return query select pay.created_at, pl.name, pay.amount, pay.status, pay.source
    from public.sub_payments pay left join public.plans pl on pl.code = pay.plan_code
    where pay.business_id = p_business and pay.status = 'applied' order by pay.created_at desc limit 50;
end $$;

----------------------------------------------------------------------------------------------
-- RPC admin platform (tanpa akses ke data operasional usaha, hanya ringkasan langganan)
----------------------------------------------------------------------------------------------
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  return jsonb_build_object(
    'usaha', (select count(*) from public.businesses),
    'coba', (select count(*) from public.businesses b where public.biz_access(b.id) = 'trial'),
    'berbayar', (select count(*) from public.businesses b where b.paid_until > now()),
    'berakhir', (select count(*) from public.businesses b where public.biz_access(b.id) = 'berakhir'),
    'pending', (select count(*) from public.sub_payments where status = 'pending'),
    'pendapatan_30', coalesce((select sum(amount) from public.sub_payments where status = 'applied' and created_at > now() - interval '30 days'), 0),
    'mrr', coalesce((select sum(p.price / p.days * 30) from public.businesses b join public.plans p on p.code = b.plan_code where b.paid_until > now()), 0));
end $$;

create function public.admin_list_businesses(p_search text default null, p_limit int default 50)
returns table (id uuid, name text, type text, owner_email text, access text, trial_ends timestamptz, paid_until timestamptz,
               plan_code text, members bigint, products bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_s text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  return query
    select b.id, b.name, b.type::text, (select u.email::text from public.members m join auth.users u on u.id = m.user_id where m.business_id = b.id and m.role = 'owner' limit 1),
           public.biz_access(b.id), b.trial_ends, b.paid_until, b.plan_code,
           (select count(*) from public.members m where m.business_id = b.id),
           (select count(*) from public.products p where p.business_id = b.id), b.created_at
      from public.businesses b
     where v_s is null or b.name ilike '%' || replace(replace(v_s, '%', ''), '_', '') || '%'
        or exists (select 1 from public.members m join auth.users u on u.id = m.user_id
                    where m.business_id = b.id and m.role = 'owner' and u.email ilike '%' || replace(replace(v_s, '%', ''), '_', '') || '%')
     order by b.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

create function public.admin_set_subscription(p_business uuid, p_plan text, p_amount numeric default null, p_note text default null)
returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_until timestamptz; v_price numeric;
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  select price into v_price from public.plans where code = p_plan;
  if v_price is null then raise exception 'Paket tidak ditemukan'; end if;
  if p_amount is not null and (not public.num_ok(p_amount) or p_amount < 0 or p_amount > 1000000000) then raise exception 'Nominal tidak valid'; end if;
  v_until := public.apply_plan(p_business, p_plan);
  insert into public.sub_payments (source, business_id, plan_code, amount, status, note, decided_by, decided_at)
  values ('manual', p_business, p_plan, coalesce(p_amount, v_price), 'applied', left(p_note, 300), auth.uid(), now());
  insert into public.admin_audit (admin_id, action, detail)
  values (auth.uid(), 'set_subscription', jsonb_build_object('business', p_business, 'plan', p_plan, 'sampai', v_until));
  return v_until;
end $$;

create function public.admin_list_payments(p_status text default 'pending', p_limit int default 50)
returns table (id uuid, created_at timestamptz, source text, ref text, payer_email text, amount numeric, status text, note text,
               business_id uuid, business_name text, plan_code text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  return query select p.id, p.created_at, p.source, p.ref, p.payer_email, p.amount, p.status, p.note, p.business_id, b.name, p.plan_code
    from public.sub_payments p left join public.businesses b on b.id = p.business_id
   where p_status is null or p.status = p_status order by p.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

create function public.admin_resolve_payment(p_payment uuid, p_business uuid, p_plan text) returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_row public.sub_payments; v_until timestamptz;
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  select * into v_row from public.sub_payments where id = p_payment for update;
  if not found or v_row.status <> 'pending' then raise exception 'Pembayaran ini tidak bisa diproses lagi'; end if;
  v_until := public.apply_plan(p_business, p_plan);
  update public.sub_payments set status = 'applied', business_id = p_business, plan_code = p_plan, decided_by = auth.uid(), decided_at = now() where id = p_payment;
  insert into public.admin_audit (admin_id, action, detail)
  values (auth.uid(), 'resolve_payment', jsonb_build_object('payment', p_payment, 'business', p_business, 'plan', p_plan));
  return v_until;
end $$;

create function public.admin_ignore_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  update public.sub_payments set status = 'ignored', decided_by = auth.uid(), decided_at = now() where id = p_payment and status = 'pending';
  if not found then raise exception 'Pembayaran ini tidak bisa diproses lagi'; end if;
  insert into public.admin_audit (admin_id, action, detail) values (auth.uid(), 'ignore_payment', jsonb_build_object('payment', p_payment));
end $$;

create function public.admin_list_plans() returns setof public.plans
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  return query select * from public.plans order by sort;
end $$;

create function public.admin_update_plan(p_code text, p_name text, p_price numeric, p_lynk_url text, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  if p_price is null or not public.num_ok(p_price) then raise exception 'Harga tidak valid'; end if;
  update public.plans set name = btrim(p_name), price = p_price, lynk_url = nullif(btrim(coalesce(p_lynk_url, '')), ''), active = p_active where code = p_code;
  if not found then raise exception 'Paket tidak ditemukan'; end if;
  insert into public.admin_audit (admin_id, action, detail) values (auth.uid(), 'update_plan', jsonb_build_object('plan', p_code, 'price', p_price, 'active', p_active));
exception when unique_violation then raise exception 'Harga itu sudah dipakai paket aktif lain (pembayaran otomatis mencocokkan lewat nominal)';
end $$;

create function public.am_i_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$ select public.is_platform_admin(); $$;

----------------------------------------------------------------------------------------------
-- Hak akses
----------------------------------------------------------------------------------------------
revoke all on public.plans, public.plan_limits, public.platform_admins, public.platform_settings, public.sub_payments, public.admin_audit from public, anon, authenticated;
revoke all on function public.trg_businesses_trial(), public.trg_langganan_guard(), public.trg_batas_paket(), public.trg_append_only(),
  public.biz_access(uuid), public.apply_plan(uuid, text), public.is_platform_admin() from public, anon, authenticated;

revoke all on function public.my_subscription(uuid), public.list_plans(), public.my_payments(uuid), public.am_i_admin(),
  public.admin_overview(), public.admin_list_businesses(text, int), public.admin_set_subscription(uuid, text, numeric, text),
  public.admin_list_payments(text, int), public.admin_resolve_payment(uuid, uuid, text), public.admin_ignore_payment(uuid),
  public.admin_list_plans(), public.admin_update_plan(text, text, numeric, text, boolean) from public, anon;
grant execute on function public.my_subscription(uuid), public.list_plans(), public.my_payments(uuid), public.am_i_admin(),
  public.admin_overview(), public.admin_list_businesses(text, int), public.admin_set_subscription(uuid, text, numeric, text),
  public.admin_list_payments(text, int), public.admin_resolve_payment(uuid, uuid, text), public.admin_ignore_payment(uuid),
  public.admin_list_plans(), public.admin_update_plan(text, text, numeric, text, boolean) to authenticated;
-- webhook: dipanggil route server dengan anon key; dijaga token rahasia di dalam fungsi
revoke all on function public.public_plans() from public;
grant execute on function public.public_plans() to anon, authenticated;
revoke all on function public.lynk_payment(text, text, text, numeric, text, jsonb) from public;
grant execute on function public.lynk_payment(text, text, text, numeric, text, jsonb) to anon, authenticated;
