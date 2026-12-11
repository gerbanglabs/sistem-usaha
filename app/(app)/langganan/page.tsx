import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import SalinTeks from '@/components/SalinTeks';
import { getContext, bisaKelola } from '@/lib/session';
import { NAMA_PAKET, waAdmin, type Langganan, type Paket } from '@/lib/langganan';
import { rp, angka, tanggal } from '@/lib/format';

export const metadata: Metadata = { title: 'Langganan' };

export default async function LanggananPage() {
  const { supabase, business, role, user } = await getContext();
  if (!bisaKelola(role)) redirect('/lainnya');
  const [{ data: lg }, { data: pk }, { data: bayar }] = await Promise.all([
    supabase.rpc('my_subscription', { p_business: business.id }),
    supabase.rpc('list_plans'),
    role === 'owner' ? supabase.rpc('my_payments', { p_business: business.id }) : Promise.resolve({ data: [] }),
  ]);
  const l = lg as Langganan | null;
  const paket = (pk ?? []) as Paket[];
  const riwayat = (bayar ?? []) as { created_at: string; plan_name: string | null; amount: number; source: string }[];
  const owner = role === 'owner';
  const wa = waAdmin(`Halo, saya sudah membayar langganan untuk usaha "${business.name}" (${user.email}). Mohon dicek.`);

  const warna = l?.status === 'berakhir' ? 'bg-merah-muda text-merah' : l?.status === 'aktif' ? 'bg-daun-muda text-daun' : 'bg-kuning-muda text-[#6B4E00]';
  const judul = l?.status === 'berakhir' ? 'Langganan berakhir' : l?.status === 'aktif' ? `Paket ${NAMA_PAKET[l.tier ?? 'usaha']} aktif` : 'Masa coba gratis';

  return (
    <>
      <div className="px-5 pt-5">
        <Link href="/lainnya" className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold"><Icon name="back" />Kembali</Link>
        <h1 className="mt-1 pb-4 text-[26px] font-extrabold tracking-tight">Langganan</h1>
      </div>

      <div className="space-y-5 px-5 pb-10">
        {l && (
          <section className={`rounded-2xl p-5 ${warna}`} aria-label="Status langganan">
            <p className="text-[20px] font-extrabold">{judul}</p>
            <p className="mt-1 text-[14px]">
              {l.status === 'berakhir'
                ? `Berakhir pada ${tanggal(l.sampai, business.timezone)}. Data Anda aman dan masih bisa dilihat. Perpanjang untuk mencatat lagi.`
                : `Berlaku sampai ${tanggal(l.sampai, business.timezone)} (${angka(l.sisa_hari)} hari lagi).`}
            </p>
            <p className="mt-2 text-[13px]">Produk {angka(l.produk)} dari {angka(l.maks_produk)} · Anggota tim {angka(l.anggota)} dari {angka(l.maks_anggota)}</p>
          </section>
        )}

        {owner ? (
          <>
            <section aria-label="Pilih paket">
              <h2 className="text-[17px] font-extrabold">Pilih paket</h2>
              <div className="mt-2 rounded-2xl bg-white p-4 text-[14px] leading-relaxed">
                <p>Saat membayar di lynk.id, <b>pakai email akun ini</b> agar paket aktif otomatis:</p>
                <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-kertas px-3 py-2">
                  <span className="min-w-0 break-all font-bold" data-testid="email-akun">{user.email}</span>
                  <SalinTeks teks={user.email ?? ''} />
                </div>
              </div>
              <div className="mt-3 space-y-3">
                {paket.map((p) => (
                  <div key={p.code} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4">
                    <div>
                      <p className="text-[16px] font-extrabold">{p.name}</p>
                      <p className="text-[13px] text-redam">Sampai {angka(p.max_products)} produk, {angka(p.max_members)} anggota tim</p>
                      <p className="num mt-1 text-[18px] font-extrabold">{rp(p.price)}</p>
                    </div>
                    {p.lynk_url ? (
                      <a href={p.lynk_url} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-xl bg-biru px-4 py-3 text-[14px] font-bold text-white">Bayar</a>
                    ) : (
                      <span className="shrink-0 text-[12.5px] text-redam">Belum tersedia</span>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-redam">
                Paket aktif beberapa menit setelah pembayaran diterima. Memperpanjang sebelum habis menambah waktu dari sisa yang ada. Belum aktif setelah 15 menit? {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="font-bold text-biru">Hubungi kami lewat WhatsApp</a> : 'Hubungi admin.'}
              </p>
            </section>

            {riwayat.length > 0 && (
              <section aria-label="Riwayat pembayaran">
                <h2 className="text-[17px] font-extrabold">Riwayat pembayaran</h2>
                <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
                  {riwayat.map((r, i) => (
                    <div key={i} className="flex items-baseline justify-between gap-3 px-4 py-3 text-[14px]">
                      <span><b>{r.plan_name ?? 'Paket'}</b><span className="block text-[12.5px] text-redam">{tanggal(r.created_at, business.timezone)}</span></span>
                      <span className="num font-bold">{rp(r.amount)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-[14px] text-redam">Pembayaran langganan hanya bisa dilakukan oleh pemilik usaha.</p>
        )}
      </div>
    </>
  );
}
