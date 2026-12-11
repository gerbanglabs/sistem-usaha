'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon, { type IconName } from './Icon';

export default function BottomNav({ stokLabel }: { stokLabel: string }) {
  const path = usePathname();
  const is = (...prefixes: string[]) => prefixes.some((p) => (p === '/' ? path === '/' : path.startsWith(p)));
  const tabs: { href: string; label: string; icon: IconName; on: boolean }[] = [
    { href: '/', label: 'Beranda', icon: 'home', on: is('/') },
    { href: '/stok', label: stokLabel, icon: 'box', on: is('/stok', '/produk') },
    { href: '/jual', label: 'Jual', icon: 'bag', on: is('/jual', '/struk') },
    { href: '/uang', label: 'Uang', icon: 'wallet', on: is('/uang') },
    { href: '/laporan', label: 'Laporan', icon: 'chart', on: is('/laporan', '/riwayat') },
  ];
  return (
    <nav
      aria-label="Menu utama"
      className="no-print fixed bottom-0 left-1/2 z-30 grid h-[76px] w-full max-w-[560px] -translate-x-1/2 grid-cols-5 items-end border-t border-garis bg-white pb-2"
    >
      {tabs.map((t) =>
        t.href === '/jual' ? (
          <Link key={t.href} href={t.href} className={`-mt-5 flex flex-col items-center gap-1 text-[12px] font-bold ${t.on ? 'text-biru' : 'text-tinta'}`}>
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-biru text-white">
              <Icon name="bag" className="h-6 w-6" />
            </span>
            {t.label}
          </Link>
        ) : (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.on ? 'page' : undefined}
            className={`flex h-14 flex-col items-center justify-center gap-1 text-[12px] font-bold ${t.on ? 'text-biru' : 'text-redam'}`}
          >
            <Icon name={t.icon} />
            {t.label}
          </Link>
        ),
      )}
    </nav>
  );
}
