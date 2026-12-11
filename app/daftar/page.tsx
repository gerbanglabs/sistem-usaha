import type { Metadata } from 'next';
import AuthForm from '@/components/AuthForm';
import Icon from '@/components/Icon';

export const metadata: Metadata = { title: 'Daftar' };

export default function DaftarPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[440px] bg-kertas px-6 pb-10 pt-16">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-biru text-white">
        <Icon name="store" className="h-7 w-7" />
      </div>
      <h1 className="mt-6 text-[30px] font-extrabold leading-tight tracking-tight">Buat akun baru</h1>
      <p className="mt-2 max-w-[34ch] text-[15px] leading-relaxed text-redam">
        Cukup email dan kata sandi. Usaha pertama Anda siap dalam beberapa menit.
      </p>
      <AuthForm mode="daftar" />
    </main>
  );
}
