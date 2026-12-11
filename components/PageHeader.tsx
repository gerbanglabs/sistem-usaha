import Link from 'next/link';
import type { ReactNode } from 'react';
import { getContext } from '@/lib/session';
import { initials } from '@/lib/format';

export default async function PageHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { user } = await getContext();
  const ini = initials((user.email ?? '?').split('@')[0].replace(/[._-]+/g, ' '));
  return (
    <header className="no-print flex items-center justify-between gap-3 px-5 pb-3 pt-6">
      <h1 className="text-[26px] font-extrabold tracking-tight">{title}</h1>
      <div className="flex items-center gap-2">
        {right}
        <Link
          href="/lainnya"
          aria-label="Akun dan pengaturan"
          className="grid h-11 w-11 place-items-center rounded-full bg-biru-muda text-[15px] font-extrabold text-biru"
        >
          {ini}
        </Link>
      </div>
    </header>
  );
}
