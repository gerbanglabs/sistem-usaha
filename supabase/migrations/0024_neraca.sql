-- 0024: Neraca sederhana (hanya-baca). Dihitung dari data yang sudah ada; tidak mengubah apa pun.
-- Aset: kas+bank+e-wallet, piutang pelanggan, persediaan (stok x modal terakhir).
-- Kewajiban: hutang pemasok, uang muka pesanan yang belum diselesaikan.
create function public.rpt_neraca(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_kas jsonb; v_kas_total numeric; v_piutang numeric; v_persediaan numeric; v_hutang numeric; v_dp numeric;
  v_aset numeric; v_kewajiban numeric;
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
  v_aset := v_kas_total + v_piutang + v_persediaan;
  v_kewajiban := v_hutang + v_dp;
  return jsonb_build_object(
    'kas', v_kas, 'kas_total', v_kas_total, 'piutang', v_piutang, 'persediaan', v_persediaan, 'total_aset', v_aset,
    'hutang_pemasok', v_hutang, 'uang_muka_pesanan', v_dp, 'total_kewajiban', v_kewajiban,
    'modal_bersih', v_aset - v_kewajiban);
end $$;
revoke all on function public.rpt_neraca(uuid) from public, anon;
grant execute on function public.rpt_neraca(uuid) to authenticated;
