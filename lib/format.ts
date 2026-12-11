const nf = new Intl.NumberFormat('id-ID');

export const rp = (n: number | string | null | undefined) => 'Rp ' + nf.format(Math.round(Number(n ?? 0)));
export const angka = (n: number | string | null | undefined) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(Number(n ?? 0));
export const ringkas = (n: number) =>
  new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

export function tanggalWaktu(iso: string, timeZone: string) {
  return new Date(iso).toLocaleString('id-ID', {
    timeZone, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).replace(/\./g, ':').replace(',', '');
}

export function tanggal(iso: string, timeZone: string) {
  return new Date(iso).toLocaleDateString('id-ID', { timeZone, day: 'numeric', month: 'long', year: 'numeric' });
}

export function hariIni(timeZone: string) {
  return new Date().toLocaleDateString('id-ID', { timeZone, weekday: 'long', day: 'numeric', month: 'long' });
}

export const tglPendek = (isoDate: string) =>
  new Date(isoDate + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

export function initials(text: string) {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** Tautan WhatsApp. Nomor 08xxx diubah menjadi 628xxx. */
export function waLink(phone: string | null | undefined, text: string) {
  const digits = (phone ?? '').replace(/\D/g, '');
  const intl = digits.startsWith('0') ? '62' + digits.slice(1) : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

/** Selisih hari (tanggal lokal) dari hari ini; negatif = sudah lewat. */
export function selisihHari(isoDate: string, timeZone: string) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone });
  return Math.round((Date.parse(isoDate) - Date.parse(today)) / 86400000);
}
