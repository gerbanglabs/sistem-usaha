import type { ReactNode } from 'react';
import PublikLayout from './PublikLayout';

export interface Bagian { judul: string; isi: ReactNode }

export default function HalamanHukum({ judul, diperbarui, pembuka, bagian }: { judul: string; diperbarui: string; pembuka: ReactNode; bagian: Bagian[] }) {
  return (
    <PublikLayout>
      <article className="mx-auto w-full max-w-[720px] px-5 pt-8 md:pt-14">
        <h1 className="text-[36px] font-extrabold leading-[1.05] tracking-tight md:text-[46px]">{judul}</h1>
        <p className="mt-3 text-[14px] text-redam">Terakhir diperbarui {diperbarui}</p>
        <div className="mt-6 text-[16.5px] leading-[1.75]">{pembuka}</div>
        <nav aria-label="Isi halaman" className="mt-8 rounded-2xl bg-white p-5">
          <p className="text-[15px] font-extrabold">Isi</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">
            {bagian.map((b, i) => <li key={i}><a href={`#b${i + 1}`} className="text-biru underline">{b.judul}</a></li>)}
          </ol>
        </nav>
        {bagian.map((b, i) => (
          <section key={i} id={`b${i + 1}`} className="mt-10 scroll-mt-6">
            <h2 className="text-[22px] font-extrabold tracking-tight">{i + 1}. {b.judul}</h2>
            <div className="mt-3 space-y-3 text-[16px] leading-[1.75] text-[#26314d] [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6">{b.isi}</div>
          </section>
        ))}
      </article>
    </PublikLayout>
  );
}
