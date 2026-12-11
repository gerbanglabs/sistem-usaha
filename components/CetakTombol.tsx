'use client';

export default function CetakTombol({ label = 'Cetak' }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="h-12 flex-1 rounded-xl bg-biru text-[15px] font-bold text-white">
      {label}
    </button>
  );
}
