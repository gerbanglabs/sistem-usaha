import type { Metadata } from 'next';
import Link from 'next/link';
import PengaturanForm from '@/components/PengaturanForm';
import LogoUsaha from '@/components/LogoUsaha';
import HapusUsaha from '@/components/HapusUsaha';
import KeluarButton from '@/components/KeluarButton';
import Icon, { type IconName } from '@/components/Icon';
import { getContext, bisaKelola } from '@/lib/session';
import { BIZ } from '@/lib/biz';
import { initials } from '@/lib/format';
import { pilihUsaha } from './actions';

export const metadata: Metadata = { title: 'Lainnya' };

const PERAN = { owner: 'Pemilik', admin: 'Admin', kasir: 'Kasir' } as const;

export default async function LainnyaPage() {
  const { business, user, role, usaha, supabase } = await getContext();
  const { data: logoRow } = await supabase.from('business_logo').select('data').eq('business_id', business.id).maybeSingle();
  const logo = (logoRow?.data as string | undefined) ?? null;
  const { data: admin } = await supabase.rpc('am_i_admin');
  const manage = bisaKelola(role);
  const email = user.email ?? '';

  const menu: { href: string; icon: IconName; label: string; show: boolean }[] = [
    { href: '/pelanggan', icon: 'users', label: 'Pelanggan', show: true },
    { href: '/riwayat', icon: 'list', label: 'Riwayat nota', show: true },
    { href: '/produk/impor', icon: 'plus', label: 'Impor produk dari Excel atau CSV', show: manage },
    { href: '/admin', icon: 'key', label: 'Pengelola platform', show: admin === true },
    { href: '/langganan', icon: 'box', label: 'Langganan dan paket', show: manage },
    { href: '/pengingat', icon: 'warn', label: 'Pengingat dan ringkasan WhatsApp', show: manage },
    { href: '/pesanan', icon: 'list', label: 'Pesanan dan uang muka (DP)', show: true },
    { href: '/cabang/baru', icon: 'plus', label: 'Tambah cabang atau gudang', show: role === 'owner' },
    { href: '/absensi', icon: 'clock', label: 'Absensi karyawan', show: true },
    { href: '/komisi', icon: 'wallet', label: 'Komisi penjualan', show: true },
    { href: '/pesanan-tetap', icon: 'clock', label: 'Pesanan langganan pelanggan', show: manage },
    { href: '/menu-qr', icon: 'store', label: 'Menu QR untuk pelanggan', show: manage },
    { href: '/promo', icon: 'plus', label: 'Promo dan voucher', show: manage },
    { href: '/pembelian', icon: 'box', label: 'Pembelian dan hutang pemasok', show: manage },
    { href: '/tim', icon: 'key', label: 'Tim dan undangan', show: manage },
    { href: '/aktivitas', icon: 'clock', label: 'Jejak aktivitas', show: manage },
    { href: '/api/export/semua', icon: 'download', label: 'Cadangan lengkap seluruh data (Excel)', show: role === 'owner' },
    { href: '/laporan/akuntan', icon: 'download', label: 'Laporan bulanan untuk akuntan', show: manage },
    { href: '/api/export?periode=bulan', icon: 'download', label: 'Ekspor data 30 hari (Excel)', show: manage },
    { href: '/sandi-baru', icon: 'key', label: 'Ganti kata sandi', show: true },
    { href: '/gabung', icon: 'plus', label: 'Gabung ke usaha lain dengan kode', show: true },
  ];

  return (
    <>
      <div className="flex items-center gap-4 px-5 pb-3 pt-6">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-biru text-[22px] font-extrabold text-white">{initials(business.name)}</div>
        <div className="min-w-0">
          <p className="truncate text-[20px] font-extrabold leading-tight">{business.name}</p>
          <p className="text-[14px] text-redam">{BIZ[business.type].label} · {PERAN[role]}</p>
          <p className="truncate text-[13px] text-redam">{email}</p>
        </div>
      </div>

      <div className="space-y-6 px-5 pb-10">
        <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {menu.filter((m) => m.show).map((m) =>
            m.href.startsWith('/api/') ? (
              <a key={m.href} href={m.href} className="flex h-14 items-center gap-3 px-4 text-[15px] font-semibold">
                <span className="text-biru"><Icon name={m.icon} /></span><span className="flex-1">{m.label}</span>
                <span className="text-redam"><Icon name="next" className="h-5 w-5" /></span>
              </a>
            ) : (
              <Link key={m.href} href={m.href} className="flex h-14 items-center gap-3 px-4 text-[15px] font-semibold">
                <span className="text-biru"><Icon name={m.icon} /></span><span className="flex-1">{m.label}</span>
                <span className="text-redam"><Icon name="next" className="h-5 w-5" /></span>
              </Link>
            ),
          )}
        </div>

        {usaha.length > 1 && (
          <section>
            <h2 className="mb-3 text-[18px] font-extrabold">Pindah usaha</h2>
            <div className="divide-y divide-garis overflow-hidden rounded-2xl bg-white">
              {usaha.map((u) => (
                <form key={u.id} action={pilihUsaha} className="flex items-center gap-3 px-4 py-3">
                  <input type="hidden" name="id" value={u.id} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{u.name}</span>
                    <span className="block text-[13px] text-redam">{PERAN[u.role]}</span>
                  </span>
                  {u.id === business.id ? (
                    <span className="text-[13px] font-bold text-daun">Aktif</span>
                  ) : (
                    <button type="submit" className="h-10 rounded-xl bg-biru-muda px-4 text-[14px] font-bold text-biru">Pilih</button>
                  )}
                </form>
              ))}
            </div>
          </section>
        )}

        {role === 'owner' ? (
          <section>
            <h2 className="mb-3 text-[18px] font-extrabold">Pengaturan usaha</h2>
            <PengaturanForm businessId={business.id} name={business.name} timezone={business.timezone} allowNegative={business.allow_negative_stock} maxDiskon={Number(business.cashier_max_discount_pct)} poinRupiah={Number(business.loyalty_rupiah ?? 0)} taxPct={Number(business.tax_pct ?? 0)} servicePct={Number(business.service_pct ?? 0)} address={business.address ?? ''} phone={business.phone ?? ''} footer={business.receipt_footer ?? ''} />
            <div className="mt-4"><LogoUsaha businessId={business.id} logo={logo} /></div>
            <div className="mt-6"><HapusUsaha businessId={business.id} name={business.name} /></div>
          </section>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-[14px] text-redam">Pengaturan usaha hanya bisa diubah oleh pemilik.</p>
        )}

        <KeluarButton userId={user.id} />
      </div>
    </>
  );
}
