-- 0020: Data pengiriman untuk faktur/surat jalan (alamat kirim, kurir, ongkos kirim).
-- Informasi cetak saja: tidak mengubah total nota, omzet, piutang, atau kas.
create table public.sale_shipping (
  sale_id     uuid primary key references public.sales(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  address     text check (address is null or length(address) <= 200),
  courier     text check (courier is null or length(courier) <= 60),
  fee         numeric(14,2) not null default 0 check (fee >= 0 and fee <= 100000000000),
  updated_at  timestamptz not null default now()
);
create index sale_shipping_biz_idx on public.sale_shipping (business_id);
alter table public.sale_shipping enable row level security;
create policy shipping_select on public.sale_shipping for select to authenticated using (public.is_member(business_id));
revoke all on public.sale_shipping from public, anon, authenticated;
grant select on public.sale_shipping to authenticated;

create function public.set_sale_shipping(p_sale uuid, p_address text, p_courier text, p_fee numeric) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_biz uuid;
  v_st  public.sale_status;
  v_adr text := nullif(btrim(coalesce(p_address, '')), '');
  v_cur text := nullif(btrim(coalesce(p_courier, '')), '');
  v_fee numeric := coalesce(p_fee, 0);
begin
  select s.business_id, s.status into v_biz, v_st from public.sales s where s.id = p_sale;
  if v_uid is null or v_biz is null or not public.is_member(v_biz) then
    raise exception 'Nota tidak ditemukan' using errcode = '42501';
  end if;
  if v_st = 'batal' then raise exception 'Nota yang dibatalkan tidak bisa diubah'; end if;
  if v_adr is not null and length(v_adr) > 200 then raise exception 'Alamat kirim terlalu panjang (maksimal 200 huruf)'; end if;
  if v_cur is not null and length(v_cur) > 60 then raise exception 'Nama kurir terlalu panjang (maksimal 60 huruf)'; end if;
  if not public.num_ok(v_fee) or v_fee < 0 or v_fee > 100000000000 then raise exception 'Ongkos kirim tidak valid'; end if;
  if v_adr is null and v_cur is null and v_fee = 0 then
    delete from public.sale_shipping where sale_id = p_sale;
  else
    insert into public.sale_shipping (sale_id, business_id, address, courier, fee) values (p_sale, v_biz, v_adr, v_cur, v_fee)
    on conflict (sale_id) do update set address = excluded.address, courier = excluded.courier, fee = excluded.fee, updated_at = now();
  end if;
  perform public.log_activity(v_biz, 'pengiriman_diatur', jsonb_build_object('nota', p_sale, 'ongkir', v_fee));
end $$;
revoke all on function public.set_sale_shipping(uuid, text, text, numeric) from public, anon;
grant execute on function public.set_sale_shipping(uuid, text, text, numeric) to authenticated;
