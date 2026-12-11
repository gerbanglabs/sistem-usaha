-- Prive dan Setoran modal mempengaruhi modal pemilik: hanya pemilik/admin yang boleh mencatatnya.
-- record_cash sama dengan versi 0002, ditambah pembatasan dan penyeragaman penulisan kategori.
create or replace function public.record_cash(
  p_business uuid, p_kind public.cash_kind, p_account text, p_category text, p_amount numeric, p_note text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_role public.member_role;
  v_id   uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_cat  text := btrim(coalesce(p_category, ''));
begin
  select m.role into v_role from public.members m where m.business_id = p_business and m.user_id = v_uid;
  if v_uid is null or v_role is null then
    raise exception 'Anda tidak punya akses ke usaha ini' using errcode = '42501';
  end if;
  if p_account is null or p_account not in ('tunai','bank','ewallet') then raise exception 'Akun uang tidak valid'; end if;
  if length(v_cat) = 0 or length(v_cat) > 60 then raise exception 'Kategori wajib diisi (maksimal 60 huruf)'; end if;
  if not public.num_ok(p_amount) or p_amount <= 0 then raise exception 'Jumlah uang harus lebih dari nol'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'Catatan terlalu panjang (maksimal 300 huruf)'; end if;
  if v_role = 'kasir' and p_kind = 'keluar' and coalesce(length(v_note), 0) < 3 then
    raise exception 'Tulis catatan untuk uang keluar';
  end if;
  -- penulisan seragam agar laporan laba rugi dan neraca selalu menghitungnya sebagai prive/modal
  if lower(v_cat) = 'prive' then v_cat := 'Prive'; end if;
  if lower(v_cat) = 'setoran modal' then v_cat := 'Setoran modal'; end if;
  if v_cat in ('Prive', 'Setoran modal') then
    if v_role = 'kasir' then raise exception 'Prive dan setoran modal hanya bisa dicatat pemilik atau admin' using errcode = '42501'; end if;
    if v_cat = 'Prive' and p_kind <> 'keluar' then raise exception 'Prive adalah uang keluar'; end if;
    if v_cat = 'Setoran modal' and p_kind <> 'masuk' then raise exception 'Setoran modal adalah uang masuk'; end if;
  end if;

  insert into public.cash_entries (business_id, kind, account, category, amount, note, source, created_by)
  values (p_business, p_kind, p_account, v_cat, p_amount, v_note, 'manual', v_uid)
  returning id into v_id;
  perform public.log_activity(p_business, 'kas_manual', jsonb_build_object(
    'jenis', p_kind, 'akun', p_account, 'kategori', v_cat, 'jumlah', p_amount, 'catatan', v_note));
  return v_id;
end $$;
