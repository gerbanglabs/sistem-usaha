import Link from 'next/link';

/** Segmen berupa tautan (untuk filter lewat URL, mis. periode laporan). */
export default function SegLinks({
  items,
  value,
  hrefFor,
}: {
  items: [string, string][];
  value: string;
  hrefFor: (key: string) => string;
}) {
  return (
    <nav className="flex gap-1 rounded-xl bg-[#D2D9E6] p-1">
      {items.map(([k, label]) => (
        <Link
          key={k}
          href={hrefFor(k)}
          replace
          aria-current={k === value ? 'page' : undefined}
          className={`flex min-h-10 flex-1 items-center justify-center rounded-lg text-[14px] font-bold ${k === value ? 'bg-white text-tinta' : 'text-redam'}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
