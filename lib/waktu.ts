// Pembantu tanggal dan jam di zona waktu usaha (bukan zona waktu browser).

/** Tanggal hari ini (YYYY-MM-DD) di zona waktu tertentu. */
export function hariIniDi(tz: string, sekarang = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(sekarang);
}

export function tambahHari(tgl: string, n: number): string {
  const [y, m, d] = tgl.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Awal dan akhir rentang tanggal untuk pilihan cepat. */
export function rentang(pilih: string, tz: string, sekarang = new Date()): { dari: string; sampai: string } {
  const h = hariIniDi(tz, sekarang);
  const [y, m] = h.split('-').map(Number);
  const awalBulan = `${y}-${String(m).padStart(2, '0')}-01`;
  if (pilih === 'hari') return { dari: h, sampai: h };
  if (pilih === 'minggu') return { dari: tambahHari(h, -6), sampai: h };
  if (pilih === 'lalu') {
    const akhirLalu = tambahHari(awalBulan, -1);
    return { dari: `${akhirLalu.slice(0, 8)}01`, sampai: akhirLalu };
  }
  return { dari: awalBulan, sampai: h };
}

const bagian = (d: Date, tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
};

/** Tanggal + jam setempat di zona `tz` menjadi ISO UTC. Contoh: ('2026-12-10', '08:30', 'Asia/Makassar') → 2026-12-10T00:30:00.000Z */
export function keIso(tgl: string, jam: string, tz: string): string {
  const [y, mo, d] = tgl.split('-').map(Number);
  const [h, mi] = jam.split(':').map(Number);
  const tebak = Date.UTC(y, mo - 1, d, h, mi);
  let utc = tebak;
  for (let i = 0; i < 2; i++) { // dua putaran cukup, termasuk saat perpindahan jam musim
    const b = bagian(new Date(utc), tz);
    utc += tebak - Date.UTC(b.y, b.mo - 1, b.d, b.h, b.mi);
  }
  return new Date(utc).toISOString();
}

/** ISO UTC menjadi {tgl, jam} setempat di zona `tz`. */
export function dariIso(iso: string, tz: string): { tgl: string; jam: string } {
  const b = bagian(new Date(iso), tz);
  const p = (n: number) => String(n).padStart(2, '0');
  return { tgl: `${b.y}-${p(b.mo)}-${p(b.d)}`, jam: `${p(b.h)}:${p(b.mi)}` };
}

export function durasi(jam: number): string {
  const m = Math.round(jam * 60);
  return `${Math.floor(m / 60)} j ${String(m % 60).padStart(2, '0')} m`;
}
