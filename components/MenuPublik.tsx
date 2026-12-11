'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Sheet from './Sheet';
import { terjemahError } from '@/lib/errors';
import { angka, rp } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import { btnGreen, inputCls, labelCls, pesanError } from '@/lib/ui';

export type MenuData = {
  nama: string; tutup: boolean; sambutan?: string | null; wajib_meja?: boolean;
  kategori?: { id: string; name: string }[];
  produk?: { id: string; name: string; price: number; unit: string | null; category_id: string | null; tersedia: boolean }[];
};
type Status = { status: 'baru' | 'diterima' | 'ditolak'; number: string; alasan: string | null };

const KUNCI = (slug: string) => `pesanan-qr:${slug}`;
const simpan = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* penyimpanan diblokir: abaikan */ } };
const baca = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export default function MenuPublik({ slug, menu, mejaAwal }: { slug: string; menu: MenuData; mejaAwal: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [kat, setKat] = useState<string>('semua');
  const [cari, setCari] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [catat, setCatat] = useState<Record<string, string>>({});
  const [buka, setBuka] = useState(false);
  const [meja, setMeja] = useState(mejaAwal);
  const [nama, setNama] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<string>(() => uuid());
  const [kirim, setKirim] = useState<{ id: string; number: string } | null>(null);
  const [status, setStatus] = useState<Status | null>(null);

  // pulihkan pesanan yang baru dikirim bila halaman dimuat ulang
  useEffect(() => {
    const t = baca(KUNCI(slug));
    if (!t) return;
    try {
      const o = JSON.parse(t) as { id: string; number: string; at: number };
      if (Date.now() - o.at < 6 * 3600_000) setKirim({ id: o.id, number: o.number }); else simpan(KUNCI(slug), null);
    } catch { simpan(KUNCI(slug), null); }
  }, [slug]);

  // pantau status pesanan sampai diterima atau ditolak
  useEffect(() => {
    if (!kirim) return;
    let batal = false;
    async function cek() {
      const { data } = await supabase.rpc('self_order_status', { p_id: kirim!.id });
      if (!batal && data) setStatus(data as Status);
    }
    cek();
    const t = setInterval(() => { if (document.visibilityState === 'visible' && (!status || status.status === 'baru')) cek(); }, 5000);
    return () => { batal = true; clearInterval(t); };
  }, [kirim, supabase, status]);

  if (menu.tutup) {
    return (
      <main className="mx-auto min-h-dvh w-full max-w-[480px] bg-kertas px-6 pt-24">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{menu.nama}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-redam">Pesan lewat QR sedang tidak tersedia. Silakan pesan langsung ke kasir atau pelayan.</p>
      </main>
    );
  }

  const produk = menu.produk ?? [];
  const tampil = produk.filter((p) => (kat === 'semua' || p.category_id === kat) && p.name.toLowerCase().includes(cari.trim().toLowerCase()));
  const dipilih = produk.filter((p) => (qty[p.id] ?? 0) > 0);
  const jumlah = dipilih.reduce((a, p) => a + qty[p.id], 0);
  const total = dipilih.reduce((a, p) => a + qty[p.id] * Number(p.price), 0);
  const ubah = (id: string, d: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(50, (q[id] ?? 0) + d)) }));

  async function pesan() {
    setBusy(true); setError(null);
    const { data, error } = await supabase.rpc('place_self_order', {
      p_slug: slug, p_table: meja.trim() || null, p_name: nama.trim() || null, p_note: note.trim() || null, p_key: key,
      p_items: dipilih.map((p) => ({ product_id: p.id, qty: qty[p.id], note: catat[p.id]?.trim() || null })),
    });
    setBusy(false);
    if (error) return setError(terjemahError(error, 'Pesanan belum terkirim. Coba lagi atau panggil pelayan.'));
    const r = data as { id: string; number: string };
    simpan(KUNCI(slug), JSON.stringify({ id: r.id, number: r.number, at: Date.now() }));
    setKirim(r); setStatus(null); setBuka(false); setQty({}); setCatat({}); setNote(''); setKey(uuid());
  }

  function pesanLagi() { simpan(KUNCI(slug), null); setKirim(null); setStatus(null); }

  if (kirim) {
    const st = status?.status ?? 'baru';
    return (
      <main className="mx-auto min-h-dvh w-full max-w-[480px] bg-kertas px-6 pb-10 pt-16" data-status-pesanan={st}>
        <p className="text-[14px] font-bold text-redam">{menu.nama}</p>
        <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-tight">
          {st === 'baru' && 'Pesanan terkirim'}{st === 'diterima' && 'Pesanan diterima'}{st === 'ditolak' && 'Pesanan tidak bisa diproses'}
        </h1>
        <p className="mt-1 text-[15px] text-redam">Nomor pesanan <b className="num text-tinta">{kirim.number}</b></p>
        <div role="status" className={`mt-5 rounded-2xl p-4 text-[15px] leading-relaxed ${st === 'ditolak' ? 'bg-merah-muda text-[#A42A1E]' : st === 'diterima' ? 'bg-[#E3F4EA] text-[#1B6B3A]' : 'bg-white'}`}>
          {st === 'baru' && 'Menunggu dikonfirmasi kasir. Halaman ini diperbarui sendiri, jangan ditutup dulu.'}
          {st === 'diterima' && 'Pesanan Anda sedang disiapkan. Pembayaran dilakukan di kasir.'}
          {st === 'ditolak' && (status?.alasan ? `${status.alasan}. ` : '') + 'Silakan hubungi kasir atau pelayan.'}
        </div>
        <button type="button" onClick={pesanLagi} className="mt-5 h-12 w-full rounded-xl bg-white text-[15px] font-bold">Pesan lagi</button>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[480px] bg-kertas pb-28">
      <header className="px-5 pb-3 pt-8">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{menu.nama}</h1>
        {menu.sambutan && <p className="mt-1 text-[14px] leading-relaxed text-redam">{menu.sambutan}</p>}
        {mejaAwal && <p className="mt-1 text-[14px] font-bold">Meja {mejaAwal}</p>}
        <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari menu" aria-label="Cari menu" className={`${inputCls} mt-4`} />
      </header>
      {(menu.kategori ?? []).length > 0 && (
        <div className="flex gap-2 overflow-x-auto px-5 pb-3" role="tablist" aria-label="Kategori">
          {[{ id: 'semua', name: 'Semua' }, ...(menu.kategori ?? [])].map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={kat === c.id} onClick={() => setKat(c.id)}
              className={`h-10 shrink-0 rounded-full px-4 text-[14px] font-bold ${kat === c.id ? 'bg-tinta text-white' : 'bg-white'}`}>{c.name}</button>
          ))}
        </div>
      )}
      <ul className="mx-5 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
        {tampil.length === 0 && <li className="p-6 text-center text-[15px] text-redam">Menu tidak ditemukan.</li>}
        {tampil.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3.5" data-menu={p.name}>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold leading-snug">{p.name}</p>
              <p className="num text-[14px] text-redam">{rp(Number(p.price))}{p.unit ? ` / ${p.unit}` : ''}</p>
            </div>
            {!p.tersedia ? <span className="text-[13px] font-bold text-merah">Habis</span> : (qty[p.id] ?? 0) > 0 ? (
              <div className="flex items-center gap-1">
                <button type="button" aria-label={`Kurangi ${p.name}`} onClick={() => ubah(p.id, -1)} className="grid h-11 w-11 place-items-center rounded-full bg-garis text-[20px] font-extrabold">−</button>
                <span className="num w-8 text-center text-[16px] font-extrabold">{qty[p.id]}</span>
                <button type="button" aria-label={`Tambah ${p.name}`} onClick={() => ubah(p.id, 1)} className="grid h-11 w-11 place-items-center rounded-full bg-biru text-[20px] font-extrabold text-white">+</button>
              </div>
            ) : (
              <button type="button" aria-label={`Pilih ${p.name}`} onClick={() => ubah(p.id, 1)} className="h-11 rounded-full bg-biru-muda px-5 text-[14px] font-extrabold text-biru">Tambah</button>
            )}
          </li>
        ))}
      </ul>

      {jumlah > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] bg-kertas/95 px-5 pb-5 pt-3">
          <button type="button" onClick={() => { setBuka(true); setError(null); }} className="flex h-14 w-full items-center justify-between rounded-2xl bg-biru px-5 text-[16px] font-extrabold text-white">
            <span>Lihat pesanan ({angka(jumlah)})</span><span className="num">{rp(total)}</span>
          </button>
        </div>
      )}

      <Sheet open={buka} title="Pesanan Anda" onClose={() => setBuka(false)}>
        <div className="space-y-3 px-5 pb-6">
          {dipilih.map((p) => (
            <div key={p.id}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[15px] font-bold">{qty[p.id]} × {p.name}</p>
                <p className="num text-[14px]">{rp(qty[p.id] * Number(p.price))}</p>
              </div>
              <input value={catat[p.id] ?? ''} maxLength={100} onChange={(e) => setCatat((c) => ({ ...c, [p.id]: e.target.value }))} placeholder="Catatan, mis. tanpa es" aria-label={`Catatan untuk ${p.name}`} className={`${inputCls} mt-1 h-10 text-[14px]`} />
            </div>
          ))}
          <p className="flex justify-between border-t border-garis pt-3 text-[16px] font-extrabold"><span>Perkiraan total</span><span className="num">{rp(total)}</span></p>
          <p className="text-[12px] leading-relaxed text-redam">Total akhir dihitung kasir, bisa berbeda bila ada pajak, biaya layanan, atau promo.</p>
          <div>
            <label htmlFor="qr-meja" className={labelCls}>Nomor meja{menu.wajib_meja ? '' : ' (kalau ada)'}</label>
            <input id="qr-meja" value={meja} maxLength={20} onChange={(e) => setMeja(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label htmlFor="qr-nama" className={labelCls}>Nama Anda (kalau mau)</label>
            <input id="qr-nama" value={nama} maxLength={40} onChange={(e) => setNama(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label htmlFor="qr-note" className={labelCls}>Pesan untuk kasir (kalau mau)</label>
            <input id="qr-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          {error && <p role="alert" className={pesanError}>{error}</p>}
          <button type="button" disabled={busy || (!!menu.wajib_meja && !meja.trim())} onClick={pesan} className={btnGreen}>{busy ? 'Mengirim…' : 'Kirim pesanan'}</button>
          <p className="text-[12px] text-redam">Pesanan dikonfirmasi kasir lebih dulu. Pembayaran dilakukan di kasir.</p>
        </div>
      </Sheet>
    </main>
  );
}
