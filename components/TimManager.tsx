'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Seg from './Seg';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { initials, tanggalWaktu, waLink } from '@/lib/format';
import { btnDark, btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';
import { terjemahError } from '@/lib/errors';
import type { Role } from '@/lib/types';

export interface Anggota { user_id: string; email: string; role: Role; joined_at: string; is_me: boolean }
export interface Undangan { id: string; role: Role; label: string | null; created_at: string; expires_at: string }

const PERAN: Record<Role, string> = { owner: 'Pemilik', admin: 'Admin', kasir: 'Kasir' };
export const IZIN: [string, string, string][] = [
  ['batal', 'Batalkan nota dan retur', 'Boleh membatalkan nota dan menerima retur barang.'],
  ['stok', 'Atur stok dan stok opname', 'Boleh menambah/mengurangi stok dan menghitung stok fisik. Tidak bisa mengubah harga atau data barang.'],
  ['laporan', 'Lihat laba dan laporan laba rugi', 'Boleh melihat laba, laba rugi, dan arus kas. Neraca dan laporan akuntan tetap hanya pemilik dan admin.'],
];

export default function TimManager({
  businessId,
  businessName,
  timezone,
  myRole,
  members,
  invites,
  izin = {},
}: {
  businessId: string;
  businessName: string;
  timezone: string;
  myRole: Role;
  members: Anggota[];
  invites: Undangan[];
  izin?: Record<string, string[]>;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [undang, setUndang] = useState(false);
  const [label, setLabel] = useState('');
  const [peran, setPeran] = useState<'kasir' | 'admin'>('kasir');
  const [kode, setKode] = useState<string | null>(null);
  const [keluarkan, setKeluarkan] = useState<Anggota | null>(null);
  const [akses, setAkses] = useState<Anggota | null>(null);
  const [pilihIzin, setPilihIzin] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOwner = myRole === 'owner';

  async function jalankan(fn: () => PromiseLike<{ error: { message?: string } | null }>, ok: string) {
    setBusy(true);
    setError(null);
    const { error } = await fn();
    setBusy(false);
    if (error) {
      setError(terjemahError(error));
      return false;
    }
    toast(ok);
    router.refresh();
    return true;
  }

  async function buatKode() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('create_invite', { p_business: businessId, p_role: peran, p_label: label.trim() || null });
    setBusy(false);
    if (error || !data) return setError(terjemahError(error, 'Kode belum bisa dibuat. Coba lagi.'));
    setKode(String(data));
    router.refresh();
  }

  function tutupUndang() {
    setUndang(false);
    setKode(null);
    setLabel('');
    setPeran('kasir');
    setError(null);
  }

  const pesanWA = kode
    ? `Halo, Anda diundang bergabung ke ${businessName} sebagai ${PERAN[peran].toLowerCase()}. Buka ${window.location.origin}/gabung#${kode} lalu masuk atau daftar. Kode: ${kode} (berlaku 72 jam, sekali pakai).`
    : '';

  return (
    <>
      <section>
        <h2 className="text-[18px] font-extrabold">Anggota ({members.length})</h2>
        <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {members.map((m) => {
            const bisaUbah = isOwner && m.role !== 'owner' && !m.is_me;
            const bisaKeluarkan = m.role !== 'owner' && !m.is_me && (isOwner || m.role === 'kasir');
            return (
              <div key={m.user_id} className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-biru-muda text-[15px] font-extrabold text-biru">{initials(m.email.split('@')[0].replace(/[._-]+/g, ' '))}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{m.email}{m.is_me ? ' (Anda)' : ''}</span>
                    <span className="block text-[13px] text-redam">{PERAN[m.role]} · bergabung {tanggalWaktu(m.joined_at, timezone).split(' ').slice(0, 3).join(' ')}</span>
                  </span>
                </div>
                {m.role === 'kasir' && (izin[m.user_id] ?? []).length > 0 && (
                  <p className="mt-1.5 pl-14 text-[12.5px] text-redam">Akses tambahan: {IZIN.filter(([k]) => (izin[m.user_id] ?? []).includes(k)).map(([, l]) => l).join(', ')}</p>
                )}
                {(bisaUbah || bisaKeluarkan) && (
                  <div className="mt-2 flex gap-4 pl-14 text-[13px] font-bold">
                    {bisaUbah && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => jalankan(() => supabase.rpc('set_member_role', { p_business: businessId, p_user: m.user_id, p_role: m.role === 'admin' ? 'kasir' : 'admin' }), `Peran diubah menjadi ${m.role === 'admin' ? 'kasir' : 'admin'}`)}
                        className="text-biru"
                      >
                        Jadikan {m.role === 'admin' ? 'kasir' : 'admin'}
                      </button>
                    )}
                    {isOwner && m.role === 'kasir' && (
                      <button type="button" onClick={() => { setError(null); setPilihIzin(izin[m.user_id] ?? []); setAkses(m); }} className="text-biru">Atur akses</button>
                    )}
                    {bisaKeluarkan && <button type="button" onClick={() => { setError(null); setKeluarkan(m); }} className="text-merah">Keluarkan</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {error && !undang && !keluarkan && <p role="alert" className={pesanError}>{error}</p>}
      </section>

      <section className="mt-7">
        <h2 className="text-[18px] font-extrabold">Undangan aktif</h2>
        {invites.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-[15px] text-redam">Tidak ada undangan yang menunggu. Kode hanya berlaku 72 jam dan sekali pakai.</p>
        ) : (
          <div className="mt-2 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
            {invites.map((i) => (
              <div key={i.id} className="flex items-center gap-3 px-4 py-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{i.label || 'Tanpa nama'} · {PERAN[i.role]}</span>
                  <span className="block text-[13px] text-redam">Berlaku sampai {tanggalWaktu(i.expires_at, timezone)}</span>
                </span>
                {(isOwner || i.role === 'kasir') && (
                  <button type="button" disabled={busy} onClick={() => jalankan(() => supabase.rpc('revoke_invite', { p_invite: i.id }), 'Undangan dibatalkan')} className="text-[13px] font-bold text-merah">Batalkan</button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <button type="button" onClick={() => setUndang(true)} className={`${btnPrimary} mt-6`}>Undang anggota baru</button>

      <Sheet open={undang} title={kode ? 'Kode undangan' : 'Undang anggota'} onClose={tutupUndang}>
        {kode ? (
          <>
            <p className="mt-1 text-[14px] text-redam">Kirim kode ini ke {label.trim() || 'calon anggota'}. Kode hanya tampil sekali dan berlaku 72 jam.</p>
            <p data-testid="kode-undangan" className="num mt-4 rounded-2xl bg-white px-4 py-5 text-center text-[22px] font-extrabold tracking-wider">{kode}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(kode); toast('Kode disalin'); } catch { toast('Salin manual dari layar'); } }} className="h-12 rounded-xl bg-white text-[14px] font-bold">Salin kode</button>
              <a href={waLink(null, pesanWA)} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center rounded-xl bg-daun text-[14px] font-bold text-white">Kirim WhatsApp</a>
            </div>
            <button type="button" onClick={tutupUndang} className={`${btnDark} mt-4`}>Selesai</button>
          </>
        ) : (
          <>
            <label htmlFor="ul" className={`${labelCls} mt-4`}>Nama (opsional)</label>
            <input id="ul" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} className={`${inputCls} mt-1.5`} placeholder="Contoh: Budi, kasir sore" />
            <p className={`${labelCls} mt-4`}>Peran</p>
            <div className="mt-2">
              <Seg items={isOwner ? [['kasir', 'Kasir'], ['admin', 'Admin']] : [['kasir', 'Kasir']]} value={peran} onChange={setPeran} />
            </div>
            <p className="mt-2 text-[13px] text-redam">
              {peran === 'kasir' ? 'Kasir bisa berjualan, melihat stok, dan mencatat uang. Tidak bisa melihat modal dan laba.' : 'Admin bisa mengelola produk, stok, pembelian, laporan, dan mengundang kasir.'}
            </p>
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button type="button" disabled={busy} onClick={buatKode} className={`${btnPrimary} mt-5`}>{busy ? 'Membuat…' : 'Buat kode undangan'}</button>
          </>
        )}
      </Sheet>

      <Sheet open={!!akses} title="Atur akses kasir" onClose={() => setAkses(null)}>
        {akses && (
          <>
            <p className="mt-1 text-[14px] leading-relaxed text-redam">{akses.email} bisa menjual, mencatat uang, dan melihat laporan hari ini. Centang tambahan akses yang boleh diberikan.</p>
            <div className="mt-4 space-y-3">
              {IZIN.map(([k, label, desc]) => (
                <label key={k} className="flex items-start gap-3 rounded-2xl bg-white p-3.5">
                  <input type="checkbox" checked={pilihIzin.includes(k)} onChange={(e) => setPilihIzin((p) => (e.target.checked ? [...p, k] : p.filter((x) => x !== k)))} className="mt-0.5 h-5 w-5" />
                  <span><b className="block text-[15px]">{label}</b><span className="text-[13px] leading-relaxed text-redam">{desc}</span></span>
                </label>
              ))}
            </div>
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button
              type="button"
              disabled={busy}
              onClick={async () => { if (await jalankan(() => supabase.rpc('set_izin', { p_business: businessId, p_user: akses.user_id, p_izin: pilihIzin }), 'Akses disimpan')) setAkses(null); }}
              className={`${btnPrimary} mt-5`}
            >{busy ? 'Menyimpan…' : 'Simpan akses'}</button>
          </>
        )}
      </Sheet>

      <Sheet open={!!keluarkan} title="Keluarkan anggota?" onClose={() => setKeluarkan(null)}>
        {keluarkan && (
          <>
            <p className="mt-1 text-[14px] text-redam">{keluarkan.email} langsung kehilangan akses ke {businessName}. Nota dan catatan yang pernah dibuatnya tetap tersimpan.</p>
            {error && <p role="alert" className={pesanError}>{error}</p>}
            <button
              type="button"
              disabled={busy}
              onClick={async () => { if (await jalankan(() => supabase.rpc('remove_member', { p_business: businessId, p_user: keluarkan.user_id }), 'Anggota dikeluarkan')) setKeluarkan(null); }}
              className="mt-5 h-14 w-full rounded-2xl bg-merah text-[16px] font-extrabold text-white disabled:bg-[#B9C2D4]"
            >
              {busy ? 'Memproses…' : 'Keluarkan'}
            </button>
            <button type="button" onClick={() => setKeluarkan(null)} className="mt-2 h-12 w-full rounded-xl text-[15px] font-bold">Batal</button>
          </>
        )}
      </Sheet>
    </>
  );
}
