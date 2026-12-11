// Pembaca payload webhook lynk.id. Format resminya tidak terdokumentasi publik, jadi pembacaan dibuat
// toleran: mencari email, nominal, nomor referensi, dan status di mana pun mereka berada dalam JSON.
// Bila tidak ada yang cocok, pembayaran masuk antrean manual di halaman admin (tidak pernah otomatis).

import { parseAngka } from './impor';

type Json = unknown;
const KUNCI = {
  email: ['email', 'customer_email', 'buyer_email', 'payer_email', 'email_pembeli'],
  jumlah: ['grand_total', 'total_amount', 'amount', 'total', 'total_price', 'price', 'nominal', 'paid_amount', 'gross_amount', 'harga'],
  ref: ['refid', 'ref_id', 'reference', 'reference_id', 'order_id', 'orderid', 'transaction_id', 'trx_id', 'invoice', 'invoice_id', 'payment_id', 'message_id', 'id'],
  status: ['status', 'payment_status', 'transaction_status', 'event', 'event_type', 'type'],
};

function telusur(obj: Json, kedalaman = 0, keluar: [string, unknown][] = []): [string, unknown][] {
  if (kedalaman > 5 || obj === null || typeof obj !== 'object') return keluar;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    keluar.push([k.toLowerCase().replace(/[^a-z0-9_]/g, ''), v]);
    if (v && typeof v === 'object') telusur(v, kedalaman + 1, keluar);
    if (keluar.length > 500) break;
  }
  return keluar;
}

export interface Ekstrak { email: string; jumlah: number | null; ref: string; status: string }

export function ekstrak(payload: Json): Ekstrak {
  const pasang = telusur(payload);
  const cari = (nama: string[], cocok: (v: unknown) => boolean) => {
    for (const n of nama) {
      const hit = pasang.find(([k, v]) => k === n && cocok(v));
      if (hit) return hit[1];
    }
    return undefined;
  };
  const teks = (v: unknown) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() !== '';
  const emailRaw = cari(KUNCI.email, (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()));
  const jumlahRaw = cari(KUNCI.jumlah, (v) => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && parseAngka(v) !== null));
  const refRaw = cari(KUNCI.ref, teks);
  const statusRaw = cari(KUNCI.status, (v) => typeof v === 'string' && v.trim() !== '');
  return {
    email: typeof emailRaw === 'string' ? emailRaw.trim().slice(0, 200) : '',
    jumlah: typeof jumlahRaw === 'number' ? jumlahRaw : typeof jumlahRaw === 'string' ? parseAngka(jumlahRaw) : null,
    ref: refRaw === undefined ? '' : String(refRaw).trim().slice(0, 120),
    status: typeof statusRaw === 'string' ? statusRaw.trim().slice(0, 40) : '',
  };
}
