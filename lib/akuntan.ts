/** Pembantu untuk ekspor laporan akuntan (murni, bisa diuji tanpa database). */

/** "2026-03" → { dari: '2026-03-01', sampai: '2026-03-31' }; null jika tidak valid. */
export function rentangBulan(bulan: string | null | undefined): { dari: string; sampai: string } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(bulan ?? '');
  if (!m) return null;
  const y = Number(m[1]);
  if (y < 2000 || y > 2100) return null;
  const mo = Number(m[2]);
  const akhir = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { dari: `${m[1]}-${m[2]}-01`, sampai: `${m[1]}-${m[2]}-${String(akhir).padStart(2, '0')}` };
}

/** Awal hari (00:00) tanggal setempat di zona waktu `tz`, sebagai ISO UTC. */
export function awalHariUtc(tanggal: string, tz: string): string {
  const [y, mo, d] = tanggal.split('-').map(Number);
  const tebak = Date.UTC(y, mo - 1, d, 0, 0, 0);
  const selisih = (t: number) => {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t));
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - t;
  };
  let t = tebak - selisih(tebak);
  t = tebak - selisih(t);
  return new Date(t).toISOString();
}

/** Hari berikutnya dari "YYYY-MM-DD". */
export function hariBerikut(tanggal: string): string {
  const [y, m, d] = tanggal.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

// Teks berawalan = + - @ dibaca Excel sebagai rumus; beri apostrof agar tetap teks
export function aman(v: unknown): string | number | boolean {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
}
