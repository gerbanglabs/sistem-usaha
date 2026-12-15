-- 0033: Kode promo langganan (hari gratis) dan pencatatan biaya pasang sekali bayar.
-- Kode promo dibuat pengelola platform, dipakai pemilik usaha di halaman Langganan: menambah hari berlangganan
-- (dihitung setelah sisa masa coba/langganan berjalan). Satu kode hanya bisa dipakai sekali per usaha dan dibatasi kuotanya.
-- Percobaan kode salah dibatasi (5 kali per 15 menit per akun) agar kode tidak bisa ditebak.
create table public.promo_codes (
  code        text primary key check (code ~ '^[A-Z0-9-]{4,24}$'),
  days        int not null check (days between 1 and 365),
  tier        text not null check (tier in ('usaha', 'bisnis')),
  max_uses    int not null check (max_uses between 1 and 100000),
  used_count  int not null default 0 check (used_count >= 0),
  expires_at  timestamptz,
  active      boolean not null default true,
  note        text check (note is null or length(note) <= 200),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (used_count <= max_uses)
);
alter table public.promo_codes enable row level security;
revoke all on public.promo_codes from public, anon, authenticated;

create table public.promo_redemptions (
  id          uuid primary key default gen_random_uuid(),
  code        text not null references public.promo_codes(code) on delete restrict,
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,
  days        int not null,
  created_at  timestamptz not null default now(),
  unique (code, business_id)
);
alter table public.promo_redemptions enable row level security;
revoke all on public.promo_redemptions from public, anon, authenticated;

create table public.promo_attempts (
  id         bigserial primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index promo_attempts_idx on public.promo_attempts (user_id, created_at desc);
alter table public.promo_attempts enable row level security;
revoke all on public.promo_attempts from public, anon, authenticated;

-- Pengelola platform: buat kode (kosongkan p_code untuk kode acak)
create function public.admin_create_promo(p_code text, p_days int, p_tier text, p_max_uses int, p_valid_days int default null, p_note text default null)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  if v_code = '' then v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)); end if;
  if v_code !~ '^[A-Z0-9-]{4,24}$' then raise exception 'Kode 4 sampai 24 huruf/angka (boleh tanda minus)'; end if;
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'Jumlah hari 1 sampai 365'; end if;
  if p_tier is null or p_tier not in ('usaha', 'bisnis') then raise exception 'Paket harus usaha atau bisnis'; end if;
  if p_max_uses is null or p_max_uses < 1 or p_max_uses > 100000 then raise exception 'Kuota pemakaian 1 sampai 100.000'; end if;
  if p_valid_days is not null and (p_valid_days < 1 or p_valid_days > 3650) then raise exception 'Masa berlaku kode 1 sampai 3650 hari'; end if;
  if exists (select 1 from public.promo_codes where code = v_code) then raise exception 'Kode sudah ada'; end if;
  insert into public.promo_codes (code, days, tier, max_uses, expires_at, note, created_by)
  values (v_code, p_days, p_tier, p_max_uses, case when p_valid_days is not null then now() + make_interval(days => p_valid_days) end,
          nullif(left(btrim(coalesce(p_note, '')), 200), ''), auth.uid());
  insert into public.admin_audit (admin_id, action, detail)
  values (auth.uid(), 'buat_promo', jsonb_build_object('kode', v_code, 'hari', p_days, 'paket', p_tier, 'kuota', p_max_uses));
  return v_code;
end $$;

create function public.admin_list_promos()
returns table (code text, days int, tier text, max_uses int, used_count int, expires_at timestamptz, active boolean, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  return query select c.code, c.days, c.tier, c.max_uses, c.used_count, c.expires_at, c.active, c.note, c.created_at
    from public.promo_codes c order by c.created_at desc limit 200;
end $$;

create function public.admin_set_promo_active(p_code text, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  update public.promo_codes set active = coalesce(p_active, false) where code = upper(btrim(coalesce(p_code, '')));
  if not found then raise exception 'Kode tidak ditemukan'; end if;
  insert into public.admin_audit (admin_id, action, detail)
  values (auth.uid(), 'ubah_promo', jsonb_build_object('kode', upper(btrim(p_code)), 'aktif', p_active));
end $$;

-- Pemilik usaha memakai kode. Kegagalan yang wajar dikembalikan sebagai {ok:false, pesan} (bukan galat)
-- supaya catatan percobaan gagal tetap tersimpan dan pembatasan percobaan bekerja.
create function public.redeem_promo(p_business uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_code text := upper(btrim(coalesce(p_code, '')));
  c public.promo_codes; b public.businesses; v_base timestamptz; v_until timestamptz; v_tier text; v_rank int; v_cur int;
begin
  if v_uid is null or not public.has_role(p_business, array['owner']::public.member_role[]) then
    raise exception 'Hanya pemilik usaha yang bisa memakai kode promo' using errcode = '42501';
  end if;
  delete from public.promo_attempts where created_at < now() - interval '1 day';
  if (select count(*) from public.promo_attempts a where a.user_id = v_uid and a.created_at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'pesan', 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  end if;
  if v_code = '' or v_code !~ '^[A-Z0-9-]{4,24}$' then
    insert into public.promo_attempts (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'pesan', 'Kode tidak dikenal. Periksa penulisannya.');
  end if;
  select * into c from public.promo_codes where code = v_code for update;
  if not found or not c.active or (c.expires_at is not null and c.expires_at <= now()) then
    insert into public.promo_attempts (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'pesan', 'Kode tidak dikenal atau sudah tidak berlaku.');
  end if;
  if exists (select 1 from public.promo_redemptions r where r.code = v_code and r.business_id = p_business) then
    return jsonb_build_object('ok', false, 'pesan', 'Kode ini sudah pernah dipakai untuk usaha ini.');
  end if;
  if c.used_count >= c.max_uses then
    return jsonb_build_object('ok', false, 'pesan', 'Kuota kode ini sudah habis.');
  end if;

  select * into b from public.businesses where id = p_business for update;
  -- hari promo ditambahkan setelah sisa masa coba / langganan yang sedang berjalan
  v_base := greatest(now(), coalesce(b.paid_until, now()), case when b.trial_ends > now() then b.trial_ends end);
  v_until := v_base + make_interval(days => c.days);
  v_rank := case c.tier when 'bisnis' then 2 else 1 end;
  v_cur := case when b.paid_until is not null and b.paid_until > now() then (case b.plan_tier when 'bisnis' then 2 else 1 end) else 0 end;
  v_tier := case when v_rank > v_cur then c.tier else b.plan_tier end;   -- tidak pernah menurunkan paket yang sedang aktif
  update public.businesses set paid_until = v_until, plan_tier = v_tier where id = p_business;
  update public.promo_codes set used_count = used_count + 1 where code = v_code;
  insert into public.promo_redemptions (code, business_id, user_id, days) values (v_code, p_business, v_uid, c.days);
  insert into public.sub_payments (source, business_id, amount, status, note, decided_at)
  values ('manual', p_business, 0, 'applied', left('Kode promo ' || v_code || ' (' || c.days || ' hari)', 300), now());
  perform public.log_activity(p_business, 'promo_dipakai', jsonb_build_object('kode', v_code, 'hari', c.days));
  return jsonb_build_object('ok', true, 'hari', c.days, 'paket', v_tier, 'sampai', v_until);
end $$;

-- Pengelola platform: catat biaya pasang / biaya satu kali (tidak mengubah masa langganan)
create function public.admin_record_fee(p_business uuid, p_amount numeric, p_note text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  if p_amount is null or not public.num_ok(p_amount) or p_amount <= 0 or p_amount > 1000000000 then raise exception 'Nominal tidak valid'; end if;
  if not exists (select 1 from public.businesses where id = p_business) then raise exception 'Usaha tidak ditemukan'; end if;
  insert into public.sub_payments (source, business_id, amount, status, note, decided_by, decided_at)
  values ('manual', p_business, p_amount, 'applied', left('Biaya pasang: ' || coalesce(nullif(btrim(p_note), ''), 'tanpa catatan'), 300), auth.uid(), now());
  insert into public.admin_audit (admin_id, action, detail)
  values (auth.uid(), 'biaya_pasang', jsonb_build_object('business', p_business, 'jumlah', p_amount));
end $$;

-- Riwayat pembayaran pemilik: tampilkan keterangan (kode promo / biaya pasang) bila bukan paket
create or replace function public.my_payments(p_business uuid) returns table (created_at timestamptz, plan_name text, amount numeric, status text, source text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_role(p_business, array['owner']::public.member_role[]) then raise exception 'Hanya pemilik'; end if;
  return query select pay.created_at, coalesce(pl.name, pay.note), pay.amount, pay.status, pay.source
    from public.sub_payments pay left join public.plans pl on pl.code = pay.plan_code
    where pay.business_id = p_business and pay.status = 'applied' order by pay.created_at desc limit 50;
end $$;

revoke all on function public.admin_create_promo(text, int, text, int, int, text) from public, anon;
revoke all on function public.admin_list_promos() from public, anon;
revoke all on function public.admin_set_promo_active(text, boolean) from public, anon;
revoke all on function public.redeem_promo(uuid, text) from public, anon;
revoke all on function public.admin_record_fee(uuid, numeric, text) from public, anon;
grant execute on function public.admin_create_promo(text, int, text, int, int, text) to authenticated;
grant execute on function public.admin_list_promos() to authenticated;
grant execute on function public.admin_set_promo_active(text, boolean) to authenticated;
grant execute on function public.redeem_promo(uuid, text) to authenticated;
grant execute on function public.admin_record_fee(uuid, numeric, text) to authenticated;

