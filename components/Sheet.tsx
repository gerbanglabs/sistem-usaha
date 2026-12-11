'use client';

import { useEffect, type ReactNode } from 'react';

/** Lembar dari bawah layar. Esc atau ketuk latar untuk menutup. */
export default function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-40">
      <div className="absolute inset-0 bg-tinta/50" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        className="absolute bottom-0 left-1/2 max-h-[92dvh] w-full max-w-[560px] -translate-x-1/2 overflow-y-auto rounded-t-[28px] bg-kertas px-5 pb-7 pt-3"
      >
        <div className="mx-auto h-1.5 w-10 rounded-full bg-[#B9C2D4]" />
        <h2 id="sheet-title" className="mt-4 text-[22px] font-extrabold tracking-tight">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
