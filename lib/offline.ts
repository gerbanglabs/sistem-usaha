// Antrean penjualan offline: disimpan di IndexedDB perangkat, dikirim ulang saat online.
// Server tetap menjadi sumber kebenaran harga, stok, dan diskon. Antrean hanya menyimpan niat transaksi
// plus kunci idempoten (p_id), jadi pengiriman ulang tidak pernah membuat nota ganda.
import type { SupabaseClient } from '@supabase/supabase-js';
import { terjemahError } from './errors';
import { rp } from './format';

export type StatusAntrean = 'menunggu' | 'gagal' | 'selisih';

export interface AntreanRec {
  id: string; // = p_id (kunci idempoten)
  userId: string;
  businessId: string;
  createdAt: string;
  payload: {
    p_business: string;
    p_items: { product_id: string; qty: number; note?: string; options?: string[] }[];
    p_method: string;
    p_paid: number;
    p_customer: string | null;
    p_discount: number;
    p_due: string | null;
    p_payments?: { method: string; amount: number }[] | null;
  };
  ringkas: { total: number; kembalian: number; metode: string; baris: { nama: string; qty: number; harga: number }[] };
  status: StatusAntrean;
  pesan?: string;
  percobaan: number;
}

const NAMA = 'sistem-usaha-offline';
const STORE = 'antrean';

function buka(): Promise<IDBDatabase> {
  return new Promise((ok, gagal) => {
    const r = indexedDB.open(NAMA, 1);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore(STORE, { keyPath: 'id' });
      s.createIndex('userId', 'userId');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => gagal(r.error);
  });
}

async function jalankan<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await buka();
  return new Promise<T>((ok, gagal) => {
    const t = db.transaction(STORE, mode);
    const rq = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); ok(rq.result); };
    t.onerror = t.onabort = () => { db.close(); gagal(t.error); };
  });
}

const kabari = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('antrean-berubah')); };

export async function tambahAntrean(r: AntreanRec) {
  await jalankan('readwrite', (s) => s.put(r));
  kabari();
}
export async function daftarAntrean(userId: string): Promise<AntreanRec[]> {
  const semua = await jalankan('readonly', (s) => s.index('userId').getAll(userId) as IDBRequest<AntreanRec[]>);
  return semua.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export async function ubahAntrean(id: string, patch: Partial<AntreanRec>) {
  const cur = await jalankan('readonly', (s) => s.get(id) as IDBRequest<AntreanRec | undefined>);
  if (cur) await jalankan('readwrite', (s) => s.put({ ...cur, ...patch }));
  kabari();
}
export async function hapusAntrean(id: string) {
  await jalankan('readwrite', (s) => s.delete(id));
  kabari();
}
export async function hapusSemuaAntrean(userId: string) {
  for (const r of await daftarAntrean(userId)) await hapusAntrean(r.id);
}

/** Galat jaringan (bukan penolakan dari server). PostgREST selalu mengisi `code` untuk penolakan. */
export function adalahGalatJaringan(e: { message?: string; code?: string } | null | undefined): boolean {
  if (!e) return false;
  return !e.code && /fetch|network|load failed|timeout|abort|connection/i.test(e.message ?? '');
}
function adalahGalatMasuk(e: { message?: string; code?: string; status?: number }): boolean {
  return e.code === 'PGRST301' || e.code === 'PGRST303' || e.status === 401 || /jwt|not authenticated|sesi/i.test(e.message ?? '');
}

export interface HasilSinkron {
  terkirim: number;
  gagal: number;
  selisih: number;
  berhenti: 'jaringan' | 'masuk' | null;
}

let sedangJalan = false;

/** Kirim antrean milik userId (urut dari yang tertua). Antrean akun lain tidak disentuh. */
export async function sinkronkan(supabase: SupabaseClient, userId: string): Promise<HasilSinkron> {
  const h: HasilSinkron = { terkirim: 0, gagal: 0, selisih: 0, berhenti: null };
  if (sedangJalan) return h;
  sedangJalan = true;
  try {
    const kerjakan = async () => {
      for (const r of (await daftarAntrean(userId)).filter((x) => x.status === 'menunggu')) {
        const { error } = await supabase.rpc('create_sale', { ...r.payload, p_id: r.id });
        if (error) {
          if (adalahGalatJaringan(error)) { h.berhenti = 'jaringan'; return; }
          if (adalahGalatMasuk(error)) { h.berhenti = 'masuk'; return; }
          await ubahAntrean(r.id, { status: 'gagal', pesan: terjemahError(error, 'Penjualan ditolak server.'), percobaan: r.percobaan + 1 });
          h.gagal++;
          continue;
        }
        // Berhasil. Bandingkan total di server dengan yang dilihat pelanggan saat offline.
        const { data } = await supabase.from('sales').select('total').eq('id', r.id).maybeSingle();
        const totalServer = data ? Number((data as { total: number }).total) : null;
        if (totalServer !== null && Math.abs(totalServer - r.ringkas.total) > 0.005) {
          await ubahAntrean(r.id, {
            status: 'selisih',
            pesan: `Tersimpan, tetapi total di server ${rp(totalServer)} berbeda dari ${rp(r.ringkas.total)} yang Anda terima saat offline (harga berubah). Periksa nota.`,
          });
          h.selisih++;
        } else {
          await hapusAntrean(r.id);
          h.terkirim++;
        }
      }
    };
    // Satu tab saja yang mengirim pada satu waktu
    if (typeof navigator !== 'undefined' && 'locks' in navigator) {
      await navigator.locks.request('sinkron-antrean', { ifAvailable: true }, async (lock) => { if (lock) await kerjakan(); });
    } else {
      await kerjakan();
    }
  } finally {
    sedangJalan = false;
  }
  return h;
}

/** Bersihkan salinan halaman di service worker (dipakai saat keluar atau ganti akun). */
export async function bersihkanCacheHalaman() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    reg?.active?.postMessage('bersihkan');
    if (typeof caches !== 'undefined') for (const k of await caches.keys()) if (k.startsWith('halaman-')) await caches.delete(k);
  } catch { /* tidak ada service worker: tidak ada yang dibersihkan */ }
}
