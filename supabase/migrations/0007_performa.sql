-- 0007: performa. Jalankan SETELAH 0001-0006. Tidak mengubah perilaku, hanya kecepatan.

-- Laporan per hari/jam: sebelumnya setiap titik grafik menyaring ulang SEMUA nota usaha
-- (30 titik x seluruh nota). Sekarang nota dibatasi ke rentang periode lewat indeks, dikelompokkan
-- sekali, lalu digabung ke deret waktu.
create or replace function public.rpt_series(p_business uuid, p_period text)
returns table (bucket timestamp, omzet numeric, trx bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (
    select from_ts, to_ts, bucket as unit,
           case bucket when 'hour' then interval '1 hour' else interval '1 day' end as step
    from public.period_bounds(p_business, p_period)
  ), t as (select bz.timezone as tz from public.businesses bz where bz.id = p_business),
  agg as (
    select date_trunc(b.unit, s.created_at at time zone t.tz) as k, sum(s.total) as omzet, count(*) as trx
    from b cross join t
    join public.sales s on s.business_id = p_business and s.status <> 'batal'
                       and s.created_at >= b.from_ts and s.created_at < b.to_ts
    group by 1
  )
  select gs.t, coalesce(a.omzet, 0), coalesce(a.trx, 0)
  from b cross join t
  cross join lateral generate_series(b.from_ts at time zone t.tz,
                                     (b.to_ts at time zone t.tz) - interval '1 second', b.step) as gs(t)
  left join agg a on a.k = gs.t
  order by gs.t;
$$;

-- Daftar piutang (status tempo) dan piutang per pelanggan: hanya sebagian kecil nota berstatus tempo
create index sales_tempo_idx on public.sales (business_id, customer_id) where status = 'tempo';
-- Impor pembaruan mencocokkan produk lewat nama persis (tak peka huruf besar)
create index products_lower_name_idx on public.products (business_id, lower(name));
-- Pembatalan/retur mencari catatan kas per nota
create index cash_entries_ref_idx on public.cash_entries (ref_id) where ref_id is not null;
-- Penghapusan usaha menelusuri tabel ini lewat business_id
create index stock_movements_biz_idx on public.stock_movements (business_id);
