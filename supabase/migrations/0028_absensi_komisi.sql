-- 0028: Absensi karyawan (masuk/pulang) dan komisi penjualan per karyawan.
-- Absensi: setiap anggota mencatat jam masuk/pulang sendiri; pemilik/admin bisa menambah, memperbaiki, menghapus.
-- Komisi: persen dari total nota tidak batal yang dibuat karyawan itu (total sudah dikurangi retur). Hanya laporan, bukan penggajian.
create table public.attendance (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  clock_in    timestamptz not null default now(),
  clock_out   timestamptz,
  lupa        boolean not null default false,  -- lupa tekan Pulang; ditutup otomatis dengan durasi 0 dan perlu diperbaiki admin
  note        text check (note is null or length(note) <= 100),
  edited_by   uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (clock_out is null or clock_out >= clock_in)
);
create unique index attendance_satu_buka on public.attendance (business_id, user_id) where clock_out is null;
create index attendance_biz_idx on public.attendance (business_id, clock_in desc);
create index attendance_user_idx on public.attendance (user_id, clock_in desc);
alter table public.attendance enable row level security;
create policy attendance_select on public.attendance for select to authenticated
  using (user_id = (select auth.uid()) and public.is_member(business_id) or public.has_role(business_id, array['owner','admin']::public.member_role[]));
revoke all on public.attendance from public, anon, authenticated;
grant select on public.attendance to authenticated;
create trigger a_langganan_guard before insert on public.attendance for each row execute function public.trg_langganan_guard();

create table public.commission_rates (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  pct         numeric(5,2) not null check (pct >= 0 and pct <= 100),
  updated_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
alter table public.commission_rates enable row level security;
create policy commission_select on public.commission_rates for select to authenticated
  using (user_id = (select auth.uid()) and public.is_member(business_id) or public.has_role(business_id, array['owner','admin']::public.member_role[]));
revoke all on public.commission_rates from public, anon, authenticated;
grant select on public.commission_rates to authenticated;

-- Shift terbuka lebih dari 16 jam dianggap lupa Pulang
create function public.clock_in(p_business uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_open public.attendance%rowtype; v_id uuid; v_tz text;
begin
  if v_uid is null or not public.is_member(p_business) then raise exception 'Anda bukan anggota usaha ini' using errcode = '42501'; end if;
  select b.timezone into v_tz from public.businesses b where b.id = p_business;
  select * into v_open from public.attendance where business_id = p_business and user_id = v_uid and clock_out is null for update;
  if found then
    if v_open.clock_in < now() - interval '16 hours' then
      update public.attendance set clock_out = clock_in, lupa = true where id = v_open.id;  -- tutup yang terlupa, durasi 0, perlu diperbaiki admin
    else
      raise exception 'Anda sudah tercatat masuk sejak % . Tekan Pulang dulu', to_char(v_open.clock_in at time zone v_tz, 'DD Mon HH24:MI');
    end if;
  end if;
  insert into public.attendance (business_id, user_id) values (p_business, v_uid) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.clock_in(uuid) from public, anon;
grant execute on function public.clock_in(uuid) to authenticated;

create function public.clock_out(p_business uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_open public.attendance%rowtype;
begin
  if v_uid is null or not public.is_member(p_business) then raise exception 'Anda bukan anggota usaha ini' using errcode = '42501'; end if;
  select * into v_open from public.attendance where business_id = p_business and user_id = v_uid and clock_out is null for update;
  if not found then raise exception 'Anda belum tercatat masuk'; end if;
  if v_open.clock_in < now() - interval '16 hours' then
    update public.attendance set clock_out = clock_in, lupa = true where id = v_open.id;
  else
    update public.attendance set clock_out = now() where id = v_open.id;
  end if;
  return v_open.id;
end $$;
revoke all on function public.clock_out(uuid) from public, anon;
grant execute on function public.clock_out(uuid) to authenticated;

-- Pemilik/admin: tambah atau perbaiki shift (mis. karyawan lupa Pulang). p_id kosong = shift baru.
create function public.save_attendance(p_business uuid, p_user uuid, p_in timestamptz, p_out timestamptz, p_note text default null, p_id uuid default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_id uuid := p_id; v_n text := nullif(btrim(coalesce(p_note, '')), ''); v_old public.attendance%rowtype;
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengatur absensi' using errcode = '42501';
  end if;
  if not exists (select 1 from public.members m where m.business_id = p_business and m.user_id = p_user) then raise exception 'Karyawan tidak ditemukan'; end if;
  if p_in is null or p_out is null then raise exception 'Isi jam masuk dan jam pulang'; end if;
  if p_out <= p_in then raise exception 'Jam pulang harus setelah jam masuk'; end if;
  if p_out - p_in > interval '24 hours' then raise exception 'Satu shift maksimal 24 jam'; end if;
  if p_out > now() + interval '5 minutes' then raise exception 'Jam pulang tidak boleh di masa depan'; end if;
  if p_in < now() - interval '400 days' then raise exception 'Tanggal terlalu lama'; end if;
  if v_n is not null and length(v_n) > 100 then raise exception 'Catatan terlalu panjang (maksimal 100 huruf)'; end if;
  if p_id is not null then
    select * into v_old from public.attendance where id = p_id and business_id = p_business for update;
    if not found then raise exception 'Data absensi tidak ditemukan'; end if;
    if v_old.user_id <> p_user then raise exception 'Karyawan tidak bisa diganti'; end if;
  end if;
  if exists (select 1 from public.attendance a where a.business_id = p_business and a.user_id = p_user and a.id is distinct from p_id
             and a.clock_in < p_out and coalesce(a.clock_out, 'infinity'::timestamptz) > p_in) then
    raise exception 'Jam ini bertabrakan dengan shift lain milik karyawan yang sama';
  end if;
  if p_id is null then
    insert into public.attendance (business_id, user_id, clock_in, clock_out, note, edited_by) values (p_business, p_user, p_in, p_out, v_n, v_uid) returning id into v_id;
  else
    update public.attendance set clock_in = p_in, clock_out = p_out, lupa = false, note = v_n, edited_by = v_uid where id = p_id;
  end if;
  perform public.log_activity(p_business, case when p_id is null then 'absensi_ditambah' else 'absensi_diperbaiki' end, jsonb_build_object('user', p_user, 'masuk', p_in, 'pulang', p_out));
  return v_id;
end $$;
revoke all on function public.save_attendance(uuid, uuid, timestamptz, timestamptz, text, uuid) from public, anon;
grant execute on function public.save_attendance(uuid, uuid, timestamptz, timestamptz, text, uuid) to authenticated;

create function public.delete_attendance(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_a public.attendance%rowtype;
begin
  select * into v_a from public.attendance where id = p_id for update;
  if not found or auth.uid() is null or not public.has_role(v_a.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Data absensi tidak ditemukan' using errcode = '42501';
  end if;
  delete from public.attendance where id = p_id;
  perform public.log_activity(v_a.business_id, 'absensi_dihapus', jsonb_build_object('user', v_a.user_id, 'masuk', v_a.clock_in));
end $$;
revoke all on function public.delete_attendance(uuid) from public, anon;
grant execute on function public.delete_attendance(uuid) to authenticated;

create function public.set_commission_rate(p_business uuid, p_user uuid, p_pct numeric) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengatur komisi' using errcode = '42501';
  end if;
  if not exists (select 1 from public.members m where m.business_id = p_business and m.user_id = p_user) then raise exception 'Karyawan tidak ditemukan'; end if;
  if p_pct is null or not public.num_ok(p_pct) or p_pct < 0 or p_pct > 100 then raise exception 'Komisi harus 0 sampai 100 persen'; end if;
  if p_pct = 0 then delete from public.commission_rates where business_id = p_business and user_id = p_user;
  else
    insert into public.commission_rates (business_id, user_id, pct) values (p_business, p_user, round(p_pct, 2))
    on conflict (business_id, user_id) do update set pct = excluded.pct, updated_at = now();
  end if;
  perform public.log_activity(p_business, 'komisi_diatur', jsonb_build_object('user', p_user, 'persen', round(p_pct, 2)));
end $$;
revoke all on function public.set_commission_rate(uuid, uuid, numeric) from public, anon;
grant execute on function public.set_commission_rate(uuid, uuid, numeric) to authenticated;

-- Rekap absensi per karyawan untuk rentang tanggal (zona waktu usaha). Kasir hanya melihat dirinya sendiri.
create function public.rpt_absensi(p_business uuid, p_from date, p_to date)
returns table (user_id uuid, email text, role public.member_role, hari integer, shift integer, jam numeric, perlu_dicek integer, sedang_masuk boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_tz text; v_admin boolean;
begin
  if v_uid is null or not public.is_member(p_business) then raise exception 'Anda bukan anggota usaha ini' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception 'Rentang tanggal tidak valid (maksimal 400 hari)'; end if;
  select b.timezone into v_tz from public.businesses b where b.id = p_business;
  v_admin := public.has_role(p_business, array['owner','admin']::public.member_role[]);
  return query
  select m.user_id, u.email::text, m.role,
         count(distinct (a.clock_in at time zone v_tz)::date)::int,
         count(a.id)::int,
         coalesce(round(sum(extract(epoch from (a.clock_out - a.clock_in)) / 3600.0) filter (where a.clock_out is not null and not a.lupa)::numeric, 2), 0),
         (count(a.id) filter (where a.lupa or (a.clock_out is null and a.clock_in < now() - interval '16 hours')))::int,
         coalesce(bool_or(a.clock_out is null and a.clock_in >= now() - interval '16 hours'), false)
    from public.members m join auth.users u on u.id = m.user_id
    left join public.attendance a on a.business_id = m.business_id and a.user_id = m.user_id
         and (a.clock_in at time zone v_tz)::date between p_from and p_to
   where m.business_id = p_business and (v_admin or m.user_id = v_uid)
   group by m.user_id, u.email, m.role, m.created_at
   order by (m.role = 'owner') desc, (m.role = 'admin') desc, m.created_at;
end $$;
revoke all on function public.rpt_absensi(uuid, date, date) from public, anon;
grant execute on function public.rpt_absensi(uuid, date, date) to authenticated;

-- Rincian shift (pemilik/admin semua, kasir hanya miliknya)
create function public.list_attendance(p_business uuid, p_from date, p_to date)
returns table (id uuid, user_id uuid, email text, clock_in timestamptz, clock_out timestamptz, lupa boolean, note text, diedit boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_tz text; v_admin boolean;
begin
  if v_uid is null or not public.is_member(p_business) then raise exception 'Anda bukan anggota usaha ini' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception 'Rentang tanggal tidak valid (maksimal 400 hari)'; end if;
  select b.timezone into v_tz from public.businesses b where b.id = p_business;
  v_admin := public.has_role(p_business, array['owner','admin']::public.member_role[]);
  return query
  select a.id, a.user_id, u.email::text, a.clock_in, a.clock_out, a.lupa, a.note, a.edited_by is not null
    from public.attendance a join auth.users u on u.id = a.user_id
   where a.business_id = p_business and (v_admin or a.user_id = v_uid)
     and (a.clock_in at time zone v_tz)::date between p_from and p_to
   order by a.clock_in desc limit 500;
end $$;
revoke all on function public.list_attendance(uuid, date, date) from public, anon;
grant execute on function public.list_attendance(uuid, date, date) to authenticated;

-- Komisi: persen x total nota tidak batal buatan karyawan itu dalam rentang tanggal. Kasir hanya melihat dirinya sendiri.
create function public.rpt_komisi(p_business uuid, p_from date, p_to date)
returns table (user_id uuid, email text, role public.member_role, pct numeric, nota integer, omzet numeric, komisi numeric)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_tz text; v_admin boolean;
begin
  if v_uid is null or not public.is_member(p_business) then raise exception 'Anda bukan anggota usaha ini' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception 'Rentang tanggal tidak valid (maksimal 400 hari)'; end if;
  select b.timezone into v_tz from public.businesses b where b.id = p_business;
  v_admin := public.has_role(p_business, array['owner','admin']::public.member_role[]);
  return query
  select m.user_id, u.email::text, m.role, coalesce(c.pct, 0),
         count(s.id)::int, coalesce(sum(s.total), 0)::numeric,
         round(coalesce(sum(s.total), 0) * coalesce(c.pct, 0) / 100, 0)::numeric
    from public.members m join auth.users u on u.id = m.user_id
    left join public.commission_rates c on c.business_id = m.business_id and c.user_id = m.user_id
    left join public.sales s on s.business_id = m.business_id and s.cashier_id = m.user_id and s.status <> 'batal'
         and (s.created_at at time zone v_tz)::date between p_from and p_to
   where m.business_id = p_business and (v_admin or m.user_id = v_uid)
   group by m.user_id, u.email, m.role, m.created_at, c.pct
   order by (m.role = 'owner') desc, (m.role = 'admin') desc, m.created_at;
end $$;
revoke all on function public.rpt_komisi(uuid, date, date) from public, anon;
grant execute on function public.rpt_komisi(uuid, date, date) to authenticated;
