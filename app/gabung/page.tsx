import type { Metadata } from 'next';
import Link from 'next/link';
import GabungForm from '@/components/GabungForm';

export const metadata: Metadata = { title: 'Gabung ke usaha' };

export default function GabungPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[520px] bg-kertas px-5 pb-10 pt-10">
      <GabungForm />
      <p className="mt-8 text-center text-[14px] text-redam">
        Belum punya usaha sendiri? <Link href="/mulai" className="font-bold text-biru">Buat usaha baru</Link>
      </p>
    </main>
  );
}
