-- 0005: retur sebagian. Jalankan SETELAH 0001-0004.
-- Barang yang dikembalikan keluar dari nota (jumlah dan total nota ikut mengecil), stok kembali,
-- uang keluar dicatat di kas. Karena nota ikut diperbarui, semua laporan otomatis memakai angka bersih.
-- Riwayat retur tersimpan di sale_returns (tidak bisa diubah atau dihapus).

alter table public.cash_entries drop constraint cash_entries_source_check;
alter table public.cash_entries add constraint cash_entries_source_check
  check (source in ('manual','sale','receivable','cancel','purchase','payable','refund'));

create table public.sale_returns (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses(id) on delete cascade,
  sale_id      uuid not null references public.sales(id) on delete cascade,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  reason       text not null check (length(reason) between 3 and 300),
  method       public.pay_method check (method is null or method <> 'tempo'),
  refund       numeric(14,2) not null default 0 check (refund >= 0 and public.num_ok(refund)),
  total_before numeric(14,2) not null check (public.num_ok(total_before)),
  total_after  numeric(14,2) not null check (public.num_ok(total_after)),
  items        jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 200),
  result       jsonb not null
);
create index sale_returns_sale_idx on public.sale_returns (sale_id, created_at);
alter table public.sale_returns enable row level security;
create policy sale_returns_select on public.sale_returns for select to authenticated using (public.is_member(business_id));
create trigger sale_returns_ro before update or delete on public.sale_returns for each row execute function public.trg_append_only();
create trigger a_langganan_guard before insert on public.sale_returns for each row execute function public.trg_langganan_guard();
revoke all on public.sale_returns from public, anon, authenticated;
grant select on public.sale_returns to authenticated;

create function public.refund_sale_items(
  p_sale uuid, p_items jsonb, p_reason text, p_method public.pay_method default null, p_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid      uuid := auth.uid();
  v_s        public.sales%rowtype;
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_el       jsonb;
  v_ids      uuid[] := '{}';
  v_id       uuid;
  v_qty      numeric;
  v_si       public.sale_items%rowtype;
  v_new_qty  numeric;
  v_new_sub  numeric;
  v_ret_amt  numeric;
  v_sum_ret  numeric := 0;
  v_cost_ret numeric := 0;
  v_lines    jsonb := '[]'::jsonb;
  v_track    boolean;
  v_bal      numeric;
  v_left     int;
  v_subtotal numeric; v_disc numeric; v_total numeric;
  v_cash     numeric; v_paid numeric;
  v_method   public.pay_method;
  v_remain   numeric;
  v_pay      record;
  v_take     numeric;
  v_account  text;
  v_status   public.sale_status;
  v_rid      uuid;
  v_prev     jsonb;
  v_result   jsonb;
begin
  select * into v_s from public.sales where id = p_sale for update;
  if not found or v_uid is null or not public.has_role(v_s.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Transaksi tidak ditemukan atau Anda tidak berhak mengembalikan barang' using errcode = '42501';
  end if;

  -- kiriman ulang dengan kunci yang sama: jawab hasil sebelumnya
  if p_id is not null then
    select result into v_prev from public.sale_returns where id = p_id and sale_id = p_sale;
    if found then return v_prev || jsonb_build_object('ulang', true); end if;
  end if;

  if v_s.status = 'batal' then raise exception 'Transaksi sudah dibatalkan'; end if;
  if length(v_reason) < 3 then raise exception 'Tulis alasan retur (minimal 3 huruf)'; end if;
  if length(v_reason) > 300 then raise exception 'Alasan terlalu panjang (maksimal 300 huruf)'; end if;
  if p_method = 'tempo' then raise exception 'Pengembalian uang lewat tunai, transfer, atau QRIS'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Pilih barang yang dikembalikan'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'Terlalu banyak baris (maksimal 200)'; end if;

  -- urutkan agar penguncian baris konsisten
  for v_el in select e from jsonb_array_elements(p_items) e order by e->>'item_id' loop
    begin
      v_id  := (v_el->>'item_id')::uuid;
      v_qty := (v_el->>'qty')::numeric;
    exception when others then
      raise exception 'Data barang retur tidak valid';
    end;
    if v_id is null or v_qty is null or not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000000 then
      raise exception 'Jumlah retur harus lebih dari nol';
    end if;
    if v_id = any (v_ids) then raise exception 'Barang yang sama dipilih dua kali'; end if;
    v_ids := v_ids || v_id;

    select * into v_si from public.sale_items where id = v_id and sale_id = p_sale for update;
    if not found then raise exception 'Barang tidak ditemukan di nota ini'; end if;
    if v_qty > v_si.qty then raise exception 'Jumlah retur % melebihi jumlah di nota (%)', v_si.name, v_si.qty; end if;

    v_new_qty := v_si.qty - v_qty;
    v_new_sub := case when v_new_qty = 0 then 0 else round(v_si.price * v_new_qty, 2) end;
    v_ret_amt := v_si.subtotal - v_new_sub;
    v_sum_ret := v_sum_ret + v_ret_amt;
    v_cost_ret := v_cost_ret + round(v_si.cost * v_qty, 2);
    v_lines := v_lines || jsonb_build_object('nama', v_si.name, 'qty', v_qty, 'jumlah', v_ret_amt);

    if v_new_qty = 0 then delete from public.sale_items where id = v_si.id;
    else update public.sale_items set qty = v_new_qty, subtotal = v_new_sub where id = v_si.id; end if;

    if v_si.product_id is not null then
      select p.track_stock into v_track from public.products p where p.id = v_si.product_id;
      if coalesce(v_track, false) then
        update public.products set stock = stock + v_qty where id = v_si.product_id returning stock into v_bal;
        insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
        values (v_s.business_id, v_si.product_id, 'batal', v_qty, v_bal, p_sale, 'Retur ' || v_s.number, v_uid);
      end if;
    end if;
  end loop;

  select count(*) into v_left from public.sale_items where sale_id = p_sale;
  if v_left = 0 then raise exception 'Semua barang dikembalikan. Gunakan "Batalkan transaksi" untuk membatalkan seluruh nota.'; end if;

  -- hitung ulang nota; potongan harga ikut mengecil sebanding
  v_subtotal := v_s.subtotal - v_sum_ret;
  v_disc  := case when v_s.subtotal > 0 then round(v_s.discount * v_subtotal / v_s.subtotal, 2) else 0 end;
  v_total := v_subtotal - v_disc;
  if v_total < 0 or v_total > v_s.total then raise exception 'Perhitungan retur tidak valid'; end if;

  v_cash := greatest(0, v_s.paid - v_total);   -- uang yang harus dikembalikan (kelebihan bayar)
  v_paid := v_s.paid - v_cash;
  v_status := (case when v_paid >= v_total then 'selesai' else 'tempo' end)::public.sale_status;

  v_method := coalesce(p_method, (select pm.method from public.payments pm where pm.sale_id = p_sale order by pm.created_at desc limit 1), 'tunai');
  if v_cash > 0 then
    v_remain := v_cash;
    for v_pay in select id, amount from public.payments where sale_id = p_sale and method = v_method order by created_at desc, id loop
      exit when v_remain <= 0;
      v_take := least(v_pay.amount, v_remain);
      if v_take >= v_pay.amount then delete from public.payments where id = v_pay.id;
      else update public.payments set amount = amount - v_take where id = v_pay.id; end if;
      v_remain := v_remain - v_take;
    end loop;
    if v_remain > 0 then raise exception 'Pengembalian lewat % melebihi uang yang dibayar lewat cara itu', v_method; end if;
    v_account := case v_method when 'transfer' then 'bank' when 'qris' then 'ewallet' else 'tunai' end;
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (v_s.business_id, 'keluar', v_account, 'Retur penjualan', v_cash, 'Retur ' || v_s.number, 'refund', p_sale, v_uid);
  end if;

  update public.sales
     set subtotal = v_subtotal, discount = v_disc, total = v_total,
         cost_total = greatest(0, cost_total - v_cost_ret),
         paid = v_paid, received = case when received is null then null else greatest(0, received - v_cash) end,
         status = v_status
   where id = p_sale;

  v_rid := coalesce(p_id, gen_random_uuid());
  v_result := jsonb_build_object('id', v_rid, 'dikembalikan', v_cash, 'total_lama', v_s.total, 'total_baru', v_total, 'status', v_status);
  insert into public.sale_returns (id, business_id, sale_id, created_by, reason, method, refund, total_before, total_after, items, result)
  values (v_rid, v_s.business_id, p_sale, v_uid, v_reason, case when v_cash > 0 then v_method end, v_cash, v_s.total, v_total, v_lines, v_result);

  perform public.log_activity(v_s.business_id, 'retur_sebagian',
          jsonb_build_object('nomor', v_s.number, 'total_lama', v_s.total, 'total_baru', v_total, 'dikembalikan', v_cash, 'alasan', v_reason));
  return v_result;
end $$;

revoke all on function public.refund_sale_items(uuid, jsonb, text, public.pay_method, uuid) from public, anon;
grant execute on function public.refund_sale_items(uuid, jsonb, text, public.pay_method, uuid) to authenticated;
