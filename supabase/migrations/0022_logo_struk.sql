-- 0022: Logo usaha untuk struk dan faktur. Disimpan di tabel terpisah (bukan kolom businesses)
-- supaya tidak ikut terbawa di setiap pemuatan halaman.
create table public.business_logo (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  data        text not null check (length(data) <= 70000 and data ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$'),
  updated_at  timestamptz not null default now()
);
alter table public.business_logo enable row level security;
create policy logo_select on public.business_logo for select to authenticated using (public.is_member(business_id));
revoke all on public.business_logo from public, anon, authenticated;
grant select on public.business_logo to authenticated;

create function public.set_logo(p_business uuid, p_data text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa mengubah logo' using errcode = '42501';
  end if;
  if p_data is null or btrim(p_data) = '' then
    delete from public.business_logo where business_id = p_business;
  else
    if length(p_data) > 70000 then raise exception 'Logo terlalu besar. Pakai gambar yang lebih kecil.'; end if;
    if p_data !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' then raise exception 'Logo harus berupa gambar PNG atau JPEG'; end if;
    insert into public.business_logo (business_id, data) values (p_business, p_data)
    on conflict (business_id) do update set data = excluded.data, updated_at = now();
  end if;
  perform public.log_activity(p_business, 'logo_diubah', jsonb_build_object('hapus', p_data is null or btrim(p_data) = ''));
end $$;
revoke all on function public.set_logo(uuid, text) from public, anon;
grant execute on function public.set_logo(uuid, text) to authenticated;
