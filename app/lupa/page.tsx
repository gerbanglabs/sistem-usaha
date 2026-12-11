import type { Metadata } from 'next';
import Icon from '@/components/Icon';
import LupaForm from '@/components/LupaForm';

export const metadata: Metadata = { title: 'Lupa kata sandi' };

export default function LupaPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[440px] bg-kertas px-6 pb-10 pt-16">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-biru text-white"><Icon name="key" className="h-7 w-7" /></div>
      <h1 className="mt-6 text-[30px] font-extrabold leading-tight tracking-tight">Lupa kata sandi</h1>
      <p className="mt-2 max-w-[36ch] text-[15px] leading-relaxed text-redam">Masukkan email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.</p>
      <LupaForm />
    </main>
  );
}
