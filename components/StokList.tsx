'use client';

import { useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import Seg from './Seg';
import { angka, rp } from '@/lib/format';

export interface StokRow {
  id: string;
  name: string;
  price: number;
  stock: number;
  min_stock: number;
  track_stock: boolean;
  unit: string;
  active: boolean;
  bahan?: boolean;
  paket?: boolean;
}

export default function StokList({
  rows,
  itemL,
  initialFilter,
  canManage,
}: {
  rows: StokRow[];
  itemL: string;
  initialFilter: 'semua' | 'menipis';
  canManage: boolean;
}) {
  const [filter, setFilter] = useState<'semua' | 'menipis'>(initialFilter);
  const [q, setQ] = useState('');

  const isLow = (r: StokRow) => r.active && r.track_stock && r.stock <= r.min_stock;
  const lowCount = rows.filter(isLow).length;
  const shown = rows
    .filter((r) => (filter === 'menipis' ? isLow(r) : true))
    .filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="px-5">
      <label className="relative block">
        <span className="sr-only">Cari {itemL}</span>
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-redam"><Icon name="search" /></span>
        <input value={q} onChange={(e) => setQ(e.target.value)} className="h-12 w-full rounded-xl bg-white pl-11 pr-3 text-[15px] font-medium" placeholder={`Cari ${itemL}`} />
      </label>

      <div className="mt-3">
        <Seg
          items={[['semua', `Semua (${rows.length})`], ['menipis', `Menipis (${lowCount})`]]}
          value={filter}
          onChange={setFilter}
        />
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white p-6 text-center text-[15px] text-redam">
          {rows.length === 0
            ? `Belum ada ${itemL}. Tambah yang pertama dengan tombol + di atas.`
            : filter === 'menipis' && !q
              ? 'Semua stok aman.'
              : `Tidak ada ${itemL} dengan nama itu.`}
        </p>
      ) : (
        <div className="mt-4 divide-y divide-garis overflow-hidden rounded-2xl bg-white">
          {shown.map((r) => {
            const low = isLow(r);
            const pct = r.min_stock > 0 ? Math.min(100, (r.stock / (r.min_stock * 3)) * 100) : r.stock > 0 ? 100 : 0;
            const body = (
              <>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold">
                    {r.name}
                    {r.paket && <span className="ml-2 rounded-full bg-biru-muda px-2 py-0.5 text-[12px] font-bold text-biru">Paket</span>}
                    {r.bahan && <span className="ml-2 rounded-full bg-kuning-muda px-2 py-0.5 text-[12px] font-bold text-[#6B4E00]">Bahan</span>}
                    {!r.active && <span className="ml-2 rounded-full bg-[#E6E9F0] px-2 py-0.5 text-[12px] font-bold text-redam">Nonaktif</span>}
                  </p>
                  {r.track_stock ? (
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#DCE2EE]">
                      <div className={`h-full rounded-full ${low ? 'bg-merah' : 'bg-daun'}`} style={{ width: `${pct}%` }} />
                    </div>
                  ) : (
                    <p className="text-[13px] text-redam">{r.paket ? 'Stok mengikuti isinya' : 'Tanpa stok'}</p>
                  )}
                </div>
                <div className="w-[88px] text-right">
                  {r.track_stock ? (
                    <>
                      <p className={`num font-extrabold ${low ? 'text-merah' : ''}`}>{angka(r.stock)} {r.unit}</p>
                      <p className={`text-[12.5px] font-semibold ${low ? 'text-merah' : 'text-redam'}`}>
                        {r.stock <= 0 ? 'Habis' : low ? 'Menipis' : 'Aman'}
                      </p>
                    </>
                  ) : (
                    <p className="num font-extrabold">{rp(r.price)}</p>
                  )}
                </div>
                {canManage && <span className="text-redam"><Icon name="next" className="h-5 w-5" /></span>}
              </>
            );
            return canManage ? (
              <Link key={r.id} href={`/produk/${r.id}`} className={`flex items-center gap-3 px-4 py-3.5 ${r.active ? '' : 'opacity-60'}`}>{body}</Link>
            ) : (
              <div key={r.id} className={`flex items-center gap-3 px-4 py-3.5 ${r.active ? '' : 'opacity-60'}`}>{body}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
