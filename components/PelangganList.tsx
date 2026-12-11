'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Icon from './Icon';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { initials, rp } from '@/lib/format';
import { btnPrimary, inputCls, labelCls, pesanError } from '@/lib/ui';

export interface PelangganRow {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  piutang: number;
  trx?: number;
  spent?: number;
  hariLalu?: number | null;
  poin?: number;
}

export default function PelangganList({ businessId, rows }: { businessId: string; rows: PelangganRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'semua' | 'piutang' | 'lama'>('semua');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openForm(r?: PelangganRow) {
    setEditId(r?.id ?? null);
    setName(r?.name ?? '');
    setPhone(r?.phone ?? '');
    setNote(r?.note ?? '');
    setError(null);
    setOpen(true);
  }

  async function save() {
    if (!name.trim()) return setError('Isi nama pelanggan dulu.');
    setBusy(true);
    setError(null);
    const fields = { name: name.trim(), phone: phone.trim() || null, note: note.trim() || null };
    const { error } = editId
      ? await supabase.from('customers').update(fields).eq('id', editId)
      : await supabase.from('customers').insert({ business_id: businessId, ...fields });
    setBusy(false);
    if (error) return setError('Belum tersimpan. Coba lagi.');
    toast(editId ? 'Data pelanggan diperbarui' : `${fields.name} ditambahkan`);
    setOpen(false);
    router.refresh();
  }

  const shown = rows
    .filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((r) => filter === 'semua' || (filter === 'piutang' ? r.piutang > 0 : r.hariLalu != null && r.hariLalu >= 30))
    .sort((a, b) => (filter === 'lama' ? (b.hariLalu ?? 0) - (a.hariLalu ?? 0) : 0));

  return (
    <>
      <div className="flex gap-2">
        <label className="relative block flex-1">
          <span className="sr-only">Cari pelanggan</span>
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-redam"><Icon name="search" /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} className="h-12 w-full rounded-xl bg-white pl-11 pr-3 text-[15px] font-medium" placeholder="Cari pelanggan" />
        </label>
        <button type="button" onClick={() => openForm()} aria-label="Tambah pelanggan" className="grid h-12 w-12 place-items-center rounded-xl bg-biru text-white"><Icon name="plus" /></button>
      </div>

      <div className="mt-3 flex gap-2" role="group" aria-label="Saring pelanggan">
        {([['semua', 'Semua'], ['piutang', 'Berpiutang'], ['lama', 'Lama tak belanja']] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`h-10 rounded-full px-4 text-[13.5px] font-bold ${filter === k ? 'bg-tinta text-white' : 'bg-white text-redam'}`}>{l}</button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white p-6 text-center text-[15px] text-redam">
          {rows.length === 0 ? 'Belum ada pelanggan. Tambah dengan tombol + di atas, atau saat membuat penjualan tempo.' : filter === 'lama' ? 'Tidak ada pelanggan yang sudah 30 hari atau lebih tidak belanja.' : filter === 'piutang' ? 'Tidak ada pelanggan yang berhutang.' : 'Tidak ada pelanggan dengan nama itu.'}
        </p>
      ) : (
        <div className="mt-4 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {shown.map((r) => (
            <Link key={r.id} href={`/pelanggan/${r.id}`} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-biru-muda text-[15px] font-extrabold text-biru">{initials(r.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{r.name}</span>
                <span className="block truncate text-[13px] text-redam">{r.phone || 'Tanpa nomor'}{r.hariLalu != null ? ` · belanja terakhir ${r.hariLalu === 0 ? 'hari ini' : r.hariLalu + ' hari lalu'}` : ''}</span>
              </span>
              {r.piutang > 0 && (
                <span className="text-right">
                  <span className="num block font-extrabold text-merah">{rp(r.piutang)}</span>
                  <span className="block text-[12.5px] font-semibold text-redam">belum bayar</span>
                </span>
              )}
            </Link>
          ))}
        </div>
      )}

      <Sheet open={open} title={editId ? 'Ubah pelanggan' : 'Pelanggan baru'} onClose={() => setOpen(false)}>
        <label htmlFor="pl-nama" className={`${labelCls} mt-4`}>Nama</label>
        <input id="pl-nama" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={`${inputCls} mt-1.5`} autoFocus />
        <label htmlFor="pl-hp" className={`${labelCls} mt-4`}>Nomor WhatsApp</label>
        <input id="pl-hp" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="08123456789" />
        <label htmlFor="pl-cat" className={`${labelCls} mt-4`}>Catatan</label>
        <input id="pl-cat" value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Boleh dikosongkan" />
        {error && <p role="alert" className={pesanError}>{error}</p>}
        <button type="button" disabled={busy} onClick={save} className={`${btnPrimary} mt-5`}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
      </Sheet>
    </>
  );
}
