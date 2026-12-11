'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { terjemahError } from '@/lib/errors';
import { angka, rp } from '@/lib/format';
import { inputCls, pesanError, btnLight } from '@/lib/ui';

interface Usaha { id: string; name: string; type: string; owner_email: string | null; access: string; trial_ends: string; paid_until: string | null; plan_code: string | null; members: number; products: number }
interface Bayar { id: string; created_at: string; source: string; ref: string | null; payer_email: string | null; amount: number; note: string | null }
interface PaketA { code: string; tier: string; name: string; price: number; days: number; lynk_url: string | null; active: boolean }
interface Ringkas { usaha?: number; coba?: number; berbayar?: number; berakhir?: number; pending?: number; pendapatan_30?: number; mrr?: number }

const tgl = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const labelAkses: Record<string, string> = { trial: 'Masa coba', usaha: 'Usaha', bisnis: 'Bisnis', berakhir: 'Berakhir' };

function Pilih({ nilai, onPilih }: { nilai: Usaha | null; onPilih: (u: Usaha | null) => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [cari, setCari] = useState('');
  const [hasil, setHasil] = useState<Usaha[]>([]);
  async function telusur(v: string) {
    setCari(v);
    if (v.trim().length < 2) return setHasil([]);
    const { data } = await supabase.rpc('admin_list_businesses', { p_search: v.trim(), p_limit: 8 });
    setHasil((data ?? []) as Usaha[]);
  }
  if (nilai) return (
    <div className="flex items-center justify-between rounded-xl bg-biru-muda px-3 py-2 text-[14px]">
      <span><b>{nilai.name}</b> <span className="text-redam">{nilai.owner_email}</span></span>
      <button type="button" onClick={() => onPilih(null)} className="font-bold text-biru">Ganti</button>
    </div>
  );
  return (
    <div>
      <input className={inputCls} placeholder="Cari nama usaha atau email pemilik" value={cari} onChange={(e) => telusur(e.target.value)} aria-label="Cari usaha" />
      {hasil.length > 0 && (
        <ul className="mt-1 divide-y divide-garis overflow-hidden rounded-xl bg-white text-[14px]">
          {hasil.map((u) => <li key={u.id}><button type="button" className="w-full px-3 py-2 text-left" onClick={() => { onPilih(u); setHasil([]); }}><b>{u.name}</b> <span className="text-redam">{u.owner_email} · {labelAkses[u.access]}</span></button></li>)}
        </ul>
      )}
    </div>
  );
}

export default function AdminPanel({ ringkasan, menunggu, usaha, paket }: { ringkasan: Ringkas; menunggu: Bayar[]; usaha: Usaha[]; paket: PaketA[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [pesan, setPesan] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function jalankan(fn: () => PromiseLike<{ error: { message?: string } | null }>, sukses: string) {
    setBusy(true); setPesan(null); setOk(null);
    const { error } = await fn();
    setBusy(false);
    if (error) return setPesan(terjemahError(error));
    setOk(sukses);
    router.refresh();
  }

  // aktivasi manual
  const [u, setU] = useState<Usaha | null>(null);
  const [kode, setKode] = useState(paket.find((p) => p.active)?.code ?? '');
  const [jumlah, setJumlah] = useState('');
  const [catatan, setCatatan] = useState('');
  // pembayaran tertunda
  const [pasang, setPasang] = useState<Record<string, { u: Usaha | null; kode: string }>>({});

  const R = ringkasan;
  const kartu: [string, string][] = [
    ['Usaha terdaftar', angka(R.usaha ?? 0)], ['Masa coba', angka(R.coba ?? 0)], ['Berbayar aktif', angka(R.berbayar ?? 0)], ['Berakhir', angka(R.berakhir ?? 0)],
    ['Pendapatan 30 hari', rp(R.pendapatan_30 ?? 0)], ['Perkiraan per bulan', rp(R.mrr ?? 0)],
  ];

  return (
    <div className="space-y-7">
      <section aria-label="Ringkasan" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {kartu.map(([k, v]) => <div key={k} className="rounded-2xl bg-white p-4"><p className="text-[12.5px] text-redam">{k}</p><p className="num mt-1 text-[20px] font-extrabold">{v}</p></div>)}
      </section>

      {pesan && <p role="alert" className={pesanError}>{pesan}</p>}
      {ok && <p role="status" className="rounded-xl bg-daun-muda px-4 py-3 text-[14px] font-semibold text-daun">{ok}</p>}

      <section aria-label="Pembayaran menunggu">
        <h2 className="text-[17px] font-extrabold">Pembayaran menunggu keputusan ({angka(menunggu.length)})</h2>
        <p className="text-[13px] text-redam">Masuk ke sini bila email, nominal, atau statusnya tidak bisa dicocokkan otomatis.</p>
        <div className="mt-2 space-y-3">
          {menunggu.length === 0 && <p className="rounded-2xl bg-white p-4 text-[14px] text-redam">Tidak ada.</p>}
          {menunggu.map((m) => {
            const st = pasang[m.id] ?? { u: null, kode: paket.find((p) => p.active && Number(p.price) === Number(m.amount))?.code ?? paket[0]?.code ?? '' };
            return (
              <div key={m.id} className="rounded-2xl bg-white p-4 text-[14px]" data-pembayaran={m.ref ?? m.id}>
                <p><b className="num">{rp(m.amount)}</b> dari <b>{m.payer_email ?? 'tanpa email'}</b></p>
                <p className="text-[12.5px] text-redam">{tgl(m.created_at)} · ref {m.ref ?? '-'} · {m.note}</p>
                <div className="mt-3 space-y-2">
                  <Pilih nilai={st.u} onPilih={(x) => setPasang({ ...pasang, [m.id]: { ...st, u: x } })} />
                  <select className={inputCls} value={st.kode} onChange={(e) => setPasang({ ...pasang, [m.id]: { ...st, kode: e.target.value } })} aria-label="Paket">
                    {paket.map((p) => <option key={p.code} value={p.code}>{p.name} ({rp(p.price)})</option>)}
                  </select>
                  <div className="flex gap-2">
                    <button type="button" disabled={busy || !st.u} onClick={() => jalankan(() => supabase.rpc('admin_resolve_payment', { p_payment: m.id, p_business: st.u!.id, p_plan: st.kode }), 'Paket diaktifkan.')} className="h-11 flex-1 rounded-xl bg-daun text-[14px] font-bold text-white disabled:bg-[#B9C2D4]">Aktifkan</button>
                    <button type="button" disabled={busy} onClick={() => jalankan(() => supabase.rpc('admin_ignore_payment', { p_payment: m.id }), 'Diabaikan.')} className={`${btnLight} w-28`}>Abaikan</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-label="Aktivasi manual">
        <h2 className="text-[17px] font-extrabold">Aktifkan paket manual</h2>
        <p className="text-[13px] text-redam">Untuk pembayaran transfer langsung atau perpanjangan hadiah. Menambah waktu dari sisa yang ada.</p>
        <div className="mt-2 space-y-2 rounded-2xl bg-white p-4">
          <Pilih nilai={u} onPilih={setU} />
          <select className={inputCls} value={kode} onChange={(e) => setKode(e.target.value)} aria-label="Paket manual">{paket.filter((p) => p.active).map((p) => <option key={p.code} value={p.code}>{p.name} ({rp(p.price)})</option>)}</select>
          <input className={inputCls} inputMode="numeric" placeholder="Nominal diterima (kosong = harga paket)" value={jumlah} onChange={(e) => setJumlah(e.target.value.replace(/[^\d]/g, ''))} aria-label="Nominal" />
          <input className={inputCls} placeholder="Catatan (mis. transfer BCA 28/11)" maxLength={300} value={catatan} onChange={(e) => setCatatan(e.target.value)} aria-label="Catatan" />
          <button type="button" disabled={busy || !u} onClick={() => jalankan(() => supabase.rpc('admin_set_subscription', { p_business: u!.id, p_plan: kode, p_amount: jumlah ? Number(jumlah) : null, p_note: catatan || null }), 'Paket diaktifkan.')} className="h-12 w-full rounded-xl bg-biru text-[15px] font-bold text-white disabled:bg-[#B9C2D4]">Aktifkan paket</button>
        </div>
      </section>

      <section aria-label="Daftar usaha">
        <h2 className="text-[17px] font-extrabold">Usaha terbaru</h2>
        <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {usaha.map((b) => (
            <div key={b.id} className="px-4 py-3 text-[14px]">
              <p className="font-bold">{b.name} <span className="font-normal text-redam">· {b.type}</span></p>
              <p className="text-[12.5px] text-redam">{b.owner_email} · {labelAkses[b.access]} · {b.access === 'trial' ? `coba sampai ${tgl(b.trial_ends)}` : b.paid_until ? `sampai ${tgl(b.paid_until)}` : ''} · {b.members} anggota · {b.products} produk</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Paket dan harga">
        <h2 className="text-[17px] font-extrabold">Paket dan harga</h2>
        <p className="text-[13px] text-redam">Harga tiap paket aktif harus berbeda, karena pembayaran otomatis dicocokkan lewat nominal. Tempel tautan produk lynk.id tiap paket.</p>
        <div className="mt-2 space-y-3">{paket.map((p) => <EditPaket key={p.code} p={p} busy={busy} onSimpan={(d) => jalankan(() => supabase.rpc('admin_update_plan', { p_code: p.code, p_name: d.name, p_price: d.price, p_lynk_url: d.url, p_active: d.active }), 'Paket disimpan.')} />)}</div>
      </section>
    </div>
  );
}

function EditPaket({ p, busy, onSimpan }: { p: PaketA; busy: boolean; onSimpan: (d: { name: string; price: number; url: string; active: boolean }) => void }) {
  const [name, setName] = useState(p.name);
  const [price, setPrice] = useState(String(Number(p.price)));
  const [url, setUrl] = useState(p.lynk_url ?? '');
  const [active, setActive] = useState(p.active);
  return (
    <div className="space-y-2 rounded-2xl bg-white p-4" data-paket={p.code}>
      <p className="text-[12.5px] text-redam">{p.code} · {p.days} hari · {p.tier}</p>
      <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} aria-label={`Nama ${p.code}`} maxLength={60} />
      <input className={inputCls} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ''))} aria-label={`Harga ${p.code}`} />
      <input className={inputCls} placeholder="https://lynk.id/..." value={url} onChange={(e) => setUrl(e.target.value)} aria-label={`Tautan ${p.code}`} />
      <label className="flex items-center gap-2 text-[14px] font-semibold"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />Dijual</label>
      <button type="button" disabled={busy || !price} onClick={() => onSimpan({ name, price: Number(price), url, active })} className="h-11 w-full rounded-xl bg-biru text-[14px] font-bold text-white disabled:bg-[#B9C2D4]">Simpan</button>
    </div>
  );
}
