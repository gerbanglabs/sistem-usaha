'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import { useToast } from './Toast';
import { TIMEZONES } from '@/lib/biz';
import { btnDark, inputCls, labelCls, pesanError } from '@/lib/ui';

export default function PengaturanForm({
  businessId,
  name: initName,
  timezone: initTz,
  allowNegative: initNeg,
  maxDiskon: initDisc,
  poinRupiah: initPoin = 0,
  taxPct: initTax = 0,
  servicePct: initSvc = 0,
  address: initAddr = '',
  phone: initPhone = '',
  footer: initFooter = '',
}: {
  businessId: string;
  name: string;
  timezone: string;
  allowNegative: boolean;
  maxDiskon: number;
  poinRupiah?: number;
  taxPct?: number;
  servicePct?: number;
  address?: string;
  phone?: string;
  footer?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [name, setName] = useState(initName);
  const [tz, setTz] = useState(initTz);
  const [neg, setNeg] = useState(initNeg);
  const [disc, setDisc] = useState(String(initDisc));
  const [poin, setPoin] = useState(initPoin > 0 ? String(initPoin) : '');
  const [tax, setTax] = useState(initTax > 0 ? String(initTax) : '');
  const [svc, setSvc] = useState(initSvc > 0 ? String(initSvc) : '');
  const [addr, setAddr] = useState(initAddr);
  const [tel, setTel] = useState(initPhone);
  const [foot, setFoot] = useState(initFooter);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Nama usaha tidak boleh kosong.');
    const d = Number(disc);
    if (!Number.isFinite(d) || d < 0 || d > 100) return setError('Batas diskon kasir harus antara 0 dan 100 persen.');
    const pr = poin.trim() === '' ? 0 : Number(poin);
    if (!Number.isFinite(pr) || (pr !== 0 && (pr < 1000 || pr > 100000000))) return setError('Nilai poin: kosongkan untuk mematikan, atau isi minimal Rp1.000.');
    const tx = tax.trim() === '' ? 0 : Number(tax), sv = svc.trim() === '' ? 0 : Number(svc);
    if (!Number.isFinite(tx) || tx < 0 || tx > 30 || !Number.isFinite(sv) || sv < 0 || sv > 30) return setError('Pajak dan service charge harus antara 0 dan 30 persen.');
    setBusy(true);
    setError(null);
    const { error } = await supabase
      .from('businesses')
      .update({ name: name.trim(), timezone: tz, allow_negative_stock: neg, cashier_max_discount_pct: d, loyalty_rupiah: pr, tax_pct: tx, service_pct: sv, address: addr.trim() || null, phone: tel.trim() || null, receipt_footer: foot.trim() || null })
      .eq('id', businessId);
    setBusy(false);
    if (error) return setError('Pengaturan belum tersimpan. Coba lagi.');
    toast('Pengaturan disimpan');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="pn" className={labelCls}>Nama usaha</label>
        <input id="pn" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={`${inputCls} mt-1.5`} />
      </div>
      <div>
        <p className={labelCls}>Zona waktu</p>
        <div className="mt-1.5"><Seg items={TIMEZONES as [string, string][]} value={tz} onChange={setTz} /></div>
        <p className="mt-1.5 text-[13px] text-redam">Menentukan batas hari untuk laporan dan penutupan kasir.</p>
      </div>
      <label className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-garis bg-white px-4 py-2">
        <span>
          <span className="block text-[15px] font-semibold">Boleh jual saat stok kosong</span>
          <span className="block text-[13px] text-redam">Stok bisa menjadi minus. Berguna jika stok belum rapi dicatat.</span>
        </span>
        <span className="relative inline-block shrink-0">
          <input type="checkbox" className="peer sr-only" checked={neg} onChange={(e) => setNeg(e.target.checked)} />
          <span className="block h-7 w-12 rounded-full bg-[#B9C2D4] peer-checked:bg-daun peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-biru" />
          <span className="absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white transition peer-checked:translate-x-5" />
        </span>
      </label>
      <div>
        <label htmlFor="pd" className={labelCls}>Diskon maksimal untuk kasir (%)</label>
        <input id="pd" type="number" inputMode="decimal" min={0} max={100} value={disc} onChange={(e) => setDisc(e.target.value)} className={`${inputCls} num mt-1.5`} />
        <p className="mt-1.5 text-[13px] text-redam">Kasir tidak bisa memberi diskon lebih dari ini. Pemilik dan admin tidak dibatasi.</p>
      </div>
      <fieldset className="space-y-3 rounded-2xl bg-white p-4">
        <legend className="px-1 text-[15px] font-extrabold">Pajak dan struk</legend>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ptx" className={labelCls}>Pajak (%)</label>
            <input id="ptx" type="number" inputMode="decimal" min={0} max={30} step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="0. Contoh: 10" />
          </div>
          <div>
            <label htmlFor="psv" className={labelCls}>Service charge (%)</label>
            <input id="psv" type="number" inputMode="decimal" min={0} max={30} step="0.01" value={svc} onChange={(e) => setSvc(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="0. Contoh: 5" />
          </div>
        </div>
        <p className="text-[13px] text-redam">Ditambahkan di atas harga. Pajak dihitung atas harga + service. Omzet di laporan tidak memasukkan pajak. Kosongkan bila tidak dipakai.</p>
        <div>
          <label htmlFor="pad" className={labelCls}>Alamat di struk</label>
          <input id="pad" value={addr} maxLength={200} onChange={(e) => setAddr(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Jl. Contoh No. 1, Makassar" />
        </div>
        <div>
          <label htmlFor="ptl" className={labelCls}>Telepon di struk</label>
          <input id="ptl" type="tel" value={tel} maxLength={30} onChange={(e) => setTel(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="0411-123456" />
        </div>
        <div>
          <label htmlFor="pft" className={labelCls}>Pesan penutup struk</label>
          <input id="pft" value={foot} maxLength={200} onChange={(e) => setFoot(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Terima kasih, sampai jumpa lagi" />
        </div>
      </fieldset>
      <div>
        <label htmlFor="pp" className={labelCls}>Poin pelanggan: tiap belanja Rp … dapat 1 poin</label>
        <input id="pp" type="number" inputMode="numeric" min={1000} value={poin} onChange={(e) => setPoin(e.target.value)} className={`${inputCls} num mt-1.5`} placeholder="Kosong = poin mati. Contoh: 10000" />
        <p className="mt-1.5 text-[13px] text-redam">Poin dihitung dari belanja bersih pelanggan (nota batal dan retur ikut mengurangi). Hadiahnya Anda tentukan sendiri, lalu catat penukaran poin di profil pelanggan.</p>
      </div>
      {error && <p role="alert" className={pesanError}>{error}</p>}
      <button type="submit" disabled={busy} className={btnDark}>{busy ? 'Menyimpan…' : 'Simpan pengaturan'}</button>
    </form>
  );
}
