-- 0032: Hak akses per fitur untuk kasir.
-- Pemilik dan admin tetap bisa semuanya. Kasir bisa diberi izin tambahan satu per satu:
--   batal   : membatalkan nota dan retur barang
--   stok    : mengatur stok dan stok opname
--   laporan : melihat laba di ringkasan laporan dan laporan laba rugi
-- Izin dicek di database (bukan hanya disembunyikan di layar). Fungsi yang sudah ada tidak ditulis ulang:
-- pemeriksaan "pemilik/admin" di fungsi itu diganti otomatis dengan has_izin() di bawah, dan migrasi dibatalkan bila pola tidak ditemukan.
alter table public.members add column izin text[] not null default '{}'
  check (izin <@ array['batal','stok','laporan']::text[]);

create function public.has_izin(bid uuid, p_izin text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.members m
    where m.business_id = bid and m.user_id = (select auth.uid())
      and (m.role in ('owner', 'admin') or (m.role = 'kasir' and p_izin = any(m.izin)))
  );
$$;
revoke all on function public.has_izin(uuid, text) from public, anon;
grant execute on function public.has_izin(uuid, text) to authenticated;

do $$
declare t record; r record; v_def text; v_new text;
begin
  for t in select * from (values ('cancel_sale', 'batal'), ('refund_sale_items', 'batal'), ('adjust_stock', 'stok'),
                                 ('stock_opname', 'stok'), ('rpt_profit_loss', 'laporan'), ('rpt_summary', 'laporan')) x(fn, izin)
  loop
    for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = t.fn loop
      v_def := pg_get_functiondef(r.oid);
      v_new := regexp_replace(v_def, 'public\.has_role\(([^,()]+),\s*array\[''owner'',\s*''admin''\]::public\.member_role\[\]\)',
                              'public.has_izin(\1, ''' || t.izin || ''')', 'g');
      if v_new = v_def then raise exception 'Pemeriksaan peran tidak ditemukan di fungsi %', t.fn; end if;
      execute v_new;
    end loop;
  end loop;
end $$;

create function public.set_izin(p_business uuid, p_user uuid, p_izin text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_role public.member_role; v_izin text[]; v_email text;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner']::public.member_role[]) then
    raise exception 'Hanya pemilik yang bisa mengatur izin' using errcode = '42501';
  end if;
  select m.role into v_role from public.members m where m.business_id = p_business and m.user_id = p_user;
  if v_role is null then raise exception 'Anggota tidak ditemukan'; end if;
  if v_role <> 'kasir' then raise exception 'Izin hanya diatur untuk kasir (pemilik dan admin sudah punya semua akses)'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_izin from unnest(coalesce(p_izin, '{}')) x;
  if not (v_izin <@ array['batal','stok','laporan']::text[]) then raise exception 'Izin tidak dikenal'; end if;
  update public.members set izin = v_izin where business_id = p_business and user_id = p_user;
  select u.email::text into v_email from auth.users u where u.id = p_user;
  perform public.log_activity(p_business, 'izin_diubah', jsonb_build_object('anggota', v_email, 'izin', to_jsonb(v_izin)));
end $$;
revoke all on function public.set_izin(uuid, uuid, text[]) from public, anon;
grant execute on function public.set_izin(uuid, uuid, text[]) to authenticated;

-- Izin dicabut otomatis bila peran berubah (izin hanya berlaku untuk kasir)
create function public.trg_members_izin_reset() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.role <> old.role then new.izin := '{}'; end if;
  return new;
end $$;
create trigger members_izin_reset before update of role on public.members for each row execute function public.trg_members_izin_reset();
revoke all on function public.trg_members_izin_reset() from public, anon, authenticated;

