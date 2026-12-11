-- 0014: Stok opname massal dan retur barang ke pemasok. Tambahan murni: fungsi lama tidak berubah.

-- Opname: set stok ke hasil hitung fisik untuk banyak barang sekaligus. Hanya selisih yang dicatat.
-- Kirim ulang hasil hitung yang sama tidak mengubah apa pun (selisih sudah nol).
create function public.stock_opname(p_business uuid, p_rows jsonb, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_el    jsonb;
  v_pid   uuid;
  v_cnt   numeric;
  v_p     public.products%rowtype;
  v_diff  numeric;
  v_n     int := 0;
  v_seen  uuid[] := '{}';
  v_allow boolean;
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
  v_list  jsonb := '[]'::jsonb;
begin
  if v_uid is null or not public.has_role(p_business, array['owner','admin']::public.member_role[]) then
    raise exception 'Hanya pemilik atau admin yang bisa melakukan stok opname' using errcode = '42501';
  end if;
  if public.biz_access(p_business) = 'berakhir' then
    raise exception 'Masa langganan berakhir. Perpanjang di menu Lainnya, Langganan. Data Anda tetap aman dan masih bisa dilihat.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'Belum ada hasil hitung'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Maksimal 1.000 barang per opname'; end if;
  if v_note is not null and length(v_note) > 200 then raise exception 'Catatan terlalu panjang (maksimal 200 huruf)'; end if;
  select b.allow_negative_stock into v_allow from public.businesses b where b.id = p_business;

  for v_el in select e from jsonb_array_elements(p_rows) e order by e->>'product_id' loop
    begin
      v_pid := (v_el->>'product_id')::uuid;
      v_cnt := (v_el->>'counted')::numeric;
    exception when others then raise exception 'Data hasil hitung tidak valid';
    end;
    if v_pid is null or v_cnt is null or not public.num_ok(v_cnt) or v_cnt < 0 or v_cnt > 1000000000 or v_cnt <> round(v_cnt, 3) then
      raise exception 'Jumlah hasil hitung tidak valid (maksimal 3 angka di belakang koma)';
    end if;
    if v_pid = any (v_seen) then raise exception 'Barang yang sama muncul dua kali'; end if;
    v_seen := v_seen || v_pid;
    select * into v_p from public.products where id = v_pid and business_id = p_business for update;
    if not found then raise exception 'Barang tidak ditemukan'; end if;
    if not v_p.track_stock then raise exception 'Barang % tidak memakai stok', v_p.name; end if;
    v_diff := v_cnt - v_p.stock;
    if v_diff = 0 then continue; end if;
    update public.products set stock = v_cnt where id = v_p.id;
    insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, note, created_by)
    values (p_business, v_p.id, 'penyesuaian', v_diff, v_cnt, 'Opname' || coalesce(': ' || v_note, ''), v_uid);
    v_n := v_n + 1;
    if jsonb_array_length(v_list) < 20 then
      v_list := v_list || jsonb_build_object('produk', v_p.name, 'selisih', v_diff);
    end if;
  end loop;
  if v_n > 0 then
    perform public.log_activity(p_business, 'stok_opname', jsonb_build_object('diubah', v_n, 'catatan', v_note, 'contoh', v_list));
  end if;
  return jsonb_build_object('diubah', v_n);
end $$;

-- Retur barang ke pemasok: barang keluar dari pembelian, stok berkurang, total pembelian turun.
-- Jika pembelian sudah dibayar lebih dari total baru, kelebihannya dicatat sebagai uang kembali dari pemasok.
create function public.return_purchase_items(p_purchase uuid, p_items jsonb, p_reason text, p_account text default 'tunai')
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid    uuid := auth.uid();
  v_p      public.purchases%rowtype;
  v_el     jsonb;
  v_id     uuid;
  v_qty    numeric;
  v_pi     public.purchase_items%rowtype;
  v_prod   public.products%rowtype;
  v_ids    uuid[] := '{}';
  v_new_q  numeric;
  v_new_s  numeric;
  v_sum    numeric := 0;
  v_total  numeric;
  v_refund numeric;
  v_paid   numeric;
  v_allow  boolean;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_lines  jsonb := '[]'::jsonb;
begin
  select * into v_p from public.purchases where id = p_purchase for update;
  if not found or v_uid is null or not public.has_role(v_p.business_id, array['owner','admin']::public.member_role[]) then
    raise exception 'Pembelian tidak ditemukan' using errcode = '42501';
  end if;
  if v_p.status = 'batal' then raise exception 'Pembelian sudah dibatalkan'; end if;
  if length(v_reason) < 3 then raise exception 'Tulis alasan retur (minimal 3 huruf)'; end if;
  if length(v_reason) > 300 then raise exception 'Alasan terlalu panjang (maksimal 300 huruf)'; end if;
  if coalesce(p_account, '') not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Pilih barang yang diretur'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'Terlalu banyak baris (maksimal 200)'; end if;
  select b.allow_negative_stock into v_allow from public.businesses b where b.id = v_p.business_id;

  for v_el in select e from jsonb_array_elements(p_items) e order by e->>'item_id' loop
    begin
      v_id := (v_el->>'item_id')::uuid; v_qty := (v_el->>'qty')::numeric;
    exception when others then raise exception 'Data barang retur tidak valid';
    end;
    if v_id is null or v_qty is null or not public.num_ok(v_qty) or v_qty <= 0 or v_qty > 1000000000 or v_qty <> round(v_qty, 3) then
      raise exception 'Jumlah retur harus lebih dari nol';
    end if;
    if v_id = any (v_ids) then raise exception 'Barang yang sama dipilih dua kali'; end if;
    v_ids := v_ids || v_id;
    select * into v_pi from public.purchase_items where id = v_id and purchase_id = p_purchase for update;
    if not found then raise exception 'Barang tidak ditemukan di pembelian ini'; end if;
    if v_qty > v_pi.qty then raise exception 'Jumlah retur % melebihi jumlah dibeli (%)', v_pi.name, trim_scale(v_pi.qty); end if;

    v_new_q := v_pi.qty - v_qty;
    v_new_s := case when v_new_q = 0 then 0 else round(v_pi.cost * v_new_q, 2) end;
    v_sum   := v_sum + (v_pi.subtotal - v_new_s);
    v_lines := v_lines || jsonb_build_object('nama', v_pi.name, 'qty', v_qty);

    if v_pi.product_id is not null then
      select * into v_prod from public.products where id = v_pi.product_id for update;
      if found and v_prod.track_stock then
        if v_prod.stock - v_qty < 0 and not v_allow then
          raise exception 'Stok % tidak cukup untuk diretur ke pemasok (sisa %)', v_prod.name, trim_scale(v_prod.stock);
        end if;
        update public.products set stock = stock - v_qty where id = v_prod.id;
        insert into public.stock_movements (business_id, product_id, kind, qty, balance_after, ref_id, note, created_by)
        values (v_p.business_id, v_prod.id, 'keluar', -v_qty, v_prod.stock - v_qty, p_purchase, 'Retur ' || v_p.number, v_uid);
      end if;
    end if;
    if v_new_q = 0 then delete from public.purchase_items where id = v_pi.id;
    else update public.purchase_items set qty = v_new_q, subtotal = v_new_s where id = v_pi.id; end if;
  end loop;

  v_total  := greatest(0, v_p.total - v_sum);
  v_refund := greatest(0, v_p.paid - v_total);
  v_paid   := v_p.paid - v_refund;
  update public.purchases
     set total = v_total, paid = v_paid, status = case when v_paid >= v_total then 'lunas' else 'hutang' end
   where id = p_purchase;
  if v_refund > 0 then
    insert into public.cash_entries (business_id, kind, account, category, amount, note, source, ref_id, created_by)
    values (v_p.business_id, 'masuk', p_account, 'Retur pembelian', v_refund, 'Retur ' || v_p.number, 'refund', p_purchase, v_uid);
  end if;
  perform public.log_activity(v_p.business_id, 'retur_pembelian', jsonb_build_object(
    'nomor', v_p.number, 'alasan', v_reason, 'total_lama', v_p.total, 'total_baru', v_total, 'uang_kembali', v_refund, 'barang', v_lines));
  return jsonb_build_object('total_lama', v_p.total, 'total_baru', v_total, 'uang_kembali', v_refund);
end $$;

revoke all on function public.stock_opname(uuid, jsonb, text) from public, anon;
grant execute on function public.stock_opname(uuid, jsonb, text) to authenticated;
revoke all on function public.return_purchase_items(uuid, jsonb, text, text) from public, anon;
grant execute on function public.return_purchase_items(uuid, jsonb, text, text) to authenticated;
