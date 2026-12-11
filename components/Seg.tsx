'use client';

/** Pilihan bergaya segmen (mis. cara bayar). */
export default function Seg<T extends string>({
  items,
  value,
  onChange,
}: {
  items: [T, string][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-xl bg-[#D2D9E6] p-1" role="group">
      {items.map(([k, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={k === value}
          className={`min-h-10 flex-1 rounded-lg text-[14px] font-bold ${k === value ? 'bg-white text-tinta' : 'text-redam'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
