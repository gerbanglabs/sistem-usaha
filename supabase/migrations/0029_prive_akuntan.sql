-- 0029: Prive dan modal pemilik, serta laporan bulanan untuk akuntan.
-- Prive = pemilik mengambil uang usaha untuk keperluan pribadi. Dicatat sebagai uang keluar kategori "Prive".
-- Prive BUKAN biaya: tidak mengurangi laba, tetapi mengurangi modal pemilik. Setoran modal sudah ada (uang masuk kategori "Setoran modal").
-- 1) rpt_profit_loss: prive tidak lagi dihitung sebagai biaya (selain itu isinya sama dengan 0009).
-- 2) rpt_neraca: ditambah rincian modal disetor, prive, dan laba ditahan (kunci lama tetap ada).
-- 3) rpt_akuntan: ringkasan untuk rentang tanggal kalender (bukan 30 hari terakhir) beserta saldo kas awal/akhir.

create or replace function public.rpt_profit_loss(p_business uuid, p_period text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_from timestamptz; v_to timestamptz;
  v_omzet numeric; v_hpp numeric; v_lain numeric; v_biaya jsonb; v_total_biaya numeric; v_bahan numeric; v_prive numeric;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa melihat laba rugi' using errcode = '42501';
  end if;
  select pb.from_ts, pb.to_ts into v_from, v_to from public.period_bounds(p_business, p_period) pb;

  select coalesce(sum(s.net_total), 0), coalesce(sum(s.cost_total), 0) into v_omzet, v_hpp
    from public.sales s
   where s.business_id = p_business and s.status <> 'batal' and s.created_at >= v_from and s.created_at < v_to;

  select coalesce(sum(c.amount), 0) into v_lain
    from public.cash_entries c
   where c.business_id = p_business and c.kind = 'masuk' and c.source = 'manual' and c.category = 'Penjualan lain'
     and c.created_at >= v_from and c.created_at < v_to;

  select coalesce(jsonb_agg(jsonb_build_object('kategori', k, 'jumlah', j) order by j desc), '[]'::jsonb), coalesce(sum(j), 0)
    into v_biaya, v_total_biaya
    from (select c.category as k, sum(c.amount) as j from public.cash_entries c
           where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category not in ('Belanja bahan', 'Prive')
             and c.created_at >= v_from and c.created_at < v_to
           group by c.category) x;

  select coalesce(sum(c.amount), 0) into v_bahan
    from public.cash_entries c
   where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category = 'Belanja bahan'
     and c.created_at >= v_from and c.created_at < v_to;

  select coalesce(sum(c.amount), 0) into v_prive
    from public.cash_entries c
   where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category = 'Prive'
     and c.created_at >= v_from and c.created_at < v_to;

  return jsonb_build_object(
    'omzet', v_omzet, 'pendapatan_lain', v_lain, 'hpp', v_hpp,
    'laba_kotor', v_omzet + v_lain - v_hpp,
    'biaya', v_biaya, 'total_biaya', v_total_biaya,
    'laba_bersih', v_omzet + v_lain - v_hpp - v_total_biaya,
    'belanja_bahan_tidak_dihitung', v_bahan, 'prive_tidak_dihitung', v_prive);
end $$;

create or replace function public.rpt_neraca(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_kas jsonb; v_kas_total numeric; v_piutang numeric; v_persediaan numeric; v_hutang numeric; v_dp numeric;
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
  select coalesce(sum(case when c.kind = 'masuk' and c.category = 'Setoran modal' then c.amount end), 0),
         coalesce(sum(case when c.kind = 'keluar' and c.category = 'Prive' then c.amount end), 0) into v_modal, v_prive
    from public.cash_entries c where c.business_id = p_business and c.source = 'manual';
  v_aset := v_kas_total + v_piutang + v_persediaan;
  v_kewajiban := v_hutang + v_dp;
  return jsonb_build_object(
    'kas', v_kas, 'kas_total', v_kas_total, 'piutang', v_piutang, 'persediaan', v_persediaan, 'total_aset', v_aset,
    'hutang_pemasok', v_hutang, 'uang_muka_pesanan', v_dp, 'total_kewajiban', v_kewajiban,
    'modal_bersih', v_aset - v_kewajiban,
    'modal_disetor', v_modal, 'prive', v_prive, 'laba_ditahan', (v_aset - v_kewajiban) - v_modal + v_prive);
end $$;

create function public.rpt_akuntan(p_business uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_tz text; v_f timestamptz; v_t timestamptz;
  v_nota int; v_batal int; v_omzet numeric; v_pajak numeric; v_service numeric; v_diskon numeric; v_hpp numeric;
  v_lain numeric; v_biaya jsonb; v_total_biaya numeric; v_bahan numeric; v_modal numeric; v_prive numeric; v_pinjaman numeric; v_beli numeric;
  v_kas jsonb;
begin
  if auth.uid() is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa membuat laporan akuntan' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception 'Rentang tanggal tidak valid (maksimal 400 hari)'; end if;
  select b.timezone into v_tz from public.businesses b where b.id = p_business;
  v_f := p_from::timestamp at time zone v_tz;
  v_t := (p_to + 1)::timestamp at time zone v_tz;

  select count(*) filter (where s.status <> 'batal'), count(*) filter (where s.status = 'batal'),
         coalesce(sum(s.net_total) filter (where s.status <> 'batal'), 0), coalesce(sum(s.tax) filter (where s.status <> 'batal'), 0),
         coalesce(sum(s.service) filter (where s.status <> 'batal'), 0), coalesce(sum(s.discount) filter (where s.status <> 'batal'), 0),
         coalesce(sum(s.cost_total) filter (where s.status <> 'batal'), 0)
    into v_nota, v_batal, v_omzet, v_pajak, v_service, v_diskon, v_hpp
    from public.sales s where s.business_id = p_business and s.created_at >= v_f and s.created_at < v_t;

  select coalesce(sum(c.amount) filter (where c.kind = 'masuk' and c.category = 'Penjualan lain'), 0),
         coalesce(sum(c.amount) filter (where c.kind = 'keluar' and c.category = 'Belanja bahan'), 0),
         coalesce(sum(c.amount) filter (where c.kind = 'masuk' and c.category = 'Setoran modal'), 0),
         coalesce(sum(c.amount) filter (where c.kind = 'keluar' and c.category = 'Prive'), 0),
         coalesce(sum(c.amount) filter (where c.kind = 'masuk' and c.category = 'Pinjaman'), 0)
    into v_lain, v_bahan, v_modal, v_prive, v_pinjaman
    from public.cash_entries c where c.business_id = p_business and c.source = 'manual' and c.created_at >= v_f and c.created_at < v_t;

  select coalesce(jsonb_agg(jsonb_build_object('kategori', k, 'jumlah', j) order by j desc), '[]'::jsonb), coalesce(sum(j), 0) into v_biaya, v_total_biaya
    from (select c.category k, sum(c.amount) j from public.cash_entries c
           where c.business_id = p_business and c.kind = 'keluar' and c.source = 'manual' and c.category not in ('Belanja bahan', 'Prive')
             and c.created_at >= v_f and c.created_at < v_t group by c.category) x;

  select coalesce(sum(u.total), 0) into v_beli from public.purchases u where u.business_id = p_business and u.created_at >= v_f and u.created_at < v_t;

  select coalesce(jsonb_agg(jsonb_build_object('akun', a.account,
           'awal', a.awal, 'masuk', a.masuk, 'keluar', a.keluar, 'akhir', a.awal + a.masuk - a.keluar) order by a.ord), '[]'::jsonb) into v_kas
    from (select x.account, x.ord,
                 coalesce(sum(case when e.created_at < v_f then (case e.kind when 'masuk' then e.amount else -e.amount end) end), 0) awal,
                 coalesce(sum(case when e.created_at >= v_f and e.created_at < v_t and e.kind = 'masuk' then e.amount end), 0) masuk,
                 coalesce(sum(case when e.created_at >= v_f and e.created_at < v_t and e.kind = 'keluar' then e.amount end), 0) keluar
            from (values ('tunai', 1), ('bank', 2), ('ewallet', 3)) x(account, ord)
            left join public.cash_entries e on e.business_id = p_business and e.account = x.account and e.created_at < v_t
           group by x.account, x.ord) a;

  return jsonb_build_object(
    'dari', p_from, 'sampai', p_to, 'zona_waktu', v_tz,
    'nota', v_nota, 'nota_batal', v_batal, 'omzet', v_omzet, 'pajak', v_pajak, 'service', v_service, 'diskon', v_diskon, 'hpp', v_hpp,
    'pendapatan_lain', v_lain, 'laba_kotor', v_omzet + v_lain - v_hpp, 'biaya', v_biaya, 'total_biaya', v_total_biaya,
    'laba_bersih', v_omzet + v_lain - v_hpp - v_total_biaya,
    'belanja_bahan_tidak_dihitung', v_bahan, 'pembelian_barang', v_beli,
    'modal_disetor', v_modal, 'prive', v_prive, 'pinjaman_masuk', v_pinjaman, 'kas', v_kas);
end $$;
revoke all on function public.rpt_akuntan(uuid, date, date) from public, anon;
grant execute on function public.rpt_akuntan(uuid, date, date) to authenticated;
