import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from './supabase/server';
import type { Business, Role } from './types';

export const COOKIE_USAHA = 'aktif';

/**
 * Konteks pengguna untuk satu request: klien Supabase, pengguna, usaha aktif, dan perannya.
 * Usaha aktif dipilih lewat cookie, tetapi SELALU dicocokkan dengan keanggotaan pengguna di database,
 * jadi cookie yang dipalsukan tidak memberi akses apa pun.
 * Di-cache per request, jadi aman dipanggil dari banyak komponen.
 */
export const getContext = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/masuk');

  const { data: ms } = await supabase
    .from('members')
    .select('role, izin, businesses(*)')
    .eq('user_id', user.id)
    .order('created_at');
  const list = (ms ?? []).filter((m) => m.businesses) as unknown as { role: Role; izin: string[] | null; businesses: Business }[];
  if (list.length === 0) redirect('/mulai');

  const aktif = (await cookies()).get(COOKIE_USAHA)?.value;
  const pick = list.find((m) => m.businesses.id === aktif) ?? list[0];

  return {
    supabase,
    user,
    role: pick.role,
    izin: (pick.role === 'kasir' ? pick.izin ?? [] : []) as string[],
    business: pick.businesses,
    usaha: list.map((m) => ({ id: m.businesses.id, name: m.businesses.name, role: m.role })),
  };
});

export const bisaKelola = (role: Role) => role === 'owner' || role === 'admin';
/** Pemilik dan admin selalu boleh; kasir hanya bila diberi izin itu oleh pemilik (dicek ulang oleh database). */
export const punyaIzin = (role: Role, izin: string[], nama: 'batal' | 'stok' | 'laporan') => bisaKelola(role) || izin.includes(nama);
