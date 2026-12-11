// Pembuat perintah ESC/POS untuk printer struk thermal. Murni (tanpa browser), jadi bisa diuji penuh.
export type Baris =
  | { t: 'teks'; s: string; rata?: 'kiri' | 'tengah' | 'kanan'; tebal?: boolean; besar?: boolean }
  | { t: 'kolom'; kiri: string; kanan: string; tebal?: boolean }
  | { t: 'garis' }
  | { t: 'kosong' };
export type Lebar = 32 | 48; // karakter per baris: kertas 58 mm = 32, 80 mm = 48

const PETA: Record<string, string> = { '×': 'x', '−': '-', '–': '-', '—': '-', '·': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '•': '*', '…': '...', ' ': ' ', '€': 'EUR' };

/** Printer thermal murah hanya pasti bisa ASCII. Aksen dibuang, simbol umum diganti, sisanya jadi "?". */
export function bersihkan(s: string): string {
  let out = '';
  for (const ch of s.normalize('NFD')) {
    if (/[̀-ͯ]/.test(ch)) continue;
    const c = ch.codePointAt(0)!;
    if (PETA[ch] !== undefined) out += PETA[ch];
    else if (ch === '\n' || ch === '\t') out += ' ';
    else if (c >= 32 && c < 127) out += ch;
    else if (c < 32 || c === 127) continue; // buang karakter kendali agar tidak jadi perintah printer
    else out += '?';
  }
  return out;
}

/** Pecah teks ke baris selebar `w`, memotong kata di spasi; kata yang lebih panjang dari baris dipotong paksa. */
export function bungkus(s: string, w: number): string[] {
  const hasil: string[] = [];
  let cur = '';
  for (const kata of bersihkan(s).split(' ').filter((x) => x !== '')) {
    let k = kata;
    while (k.length > w) {
      if (cur) { hasil.push(cur); cur = ''; }
      hasil.push(k.slice(0, w)); k = k.slice(w);
    }
    if (!cur) cur = k;
    else if (cur.length + 1 + k.length <= w) cur += ' ' + k;
    else { hasil.push(cur); cur = k; }
  }
  if (cur) hasil.push(cur);
  return hasil.length ? hasil : [''];
}

const kolom = (kiri: string, kanan: string, w: number): string[] => {
  const r = bersihkan(kanan).slice(0, w);
  const sisa = w - r.length - 1;
  if (sisa < 4) return [...bungkus(kiri, w), ' '.repeat(w - r.length) + r]; // nilai terlalu panjang: tulis di baris sendiri, rata kanan
  const lines = bungkus(kiri, sisa);
  const last = lines[lines.length - 1];
  lines[lines.length - 1] = last + ' '.repeat(w - last.length - r.length) + r;
  return lines;
};

const ESC = 0x1b, GS = 0x1d, LF = 0x0a;

export function encode(dok: Baris[], lebar: Lebar, opsi: { potong?: boolean; umpan?: number } = {}): Uint8Array {
  const b: number[] = [ESC, 0x40]; // init
  const tulis = (s: string) => { for (let i = 0; i < s.length; i++) b.push(s.charCodeAt(i)); b.push(LF); };
  const rata = (r: 'kiri' | 'tengah' | 'kanan') => b.push(ESC, 0x61, r === 'tengah' ? 1 : r === 'kanan' ? 2 : 0);
  const tebal = (on: boolean) => b.push(ESC, 0x45, on ? 1 : 0);
  const besar = (on: boolean) => b.push(GS, 0x21, on ? 0x11 : 0x00);
  for (const x of dok) {
    if (x.t === 'kosong') { b.push(LF); continue; }
    if (x.t === 'garis') { rata('kiri'); tulis('-'.repeat(lebar)); continue; }
    if (x.t === 'kolom') {
      rata('kiri'); tebal(!!x.tebal);
      for (const l of kolom(x.kiri, x.kanan, lebar)) tulis(l);
      tebal(false); continue;
    }
    rata(x.rata ?? 'kiri'); tebal(!!x.tebal); besar(!!x.besar);
    for (const l of bungkus(x.s, x.besar ? Math.floor(lebar / 2) : lebar)) tulis(l);
    besar(false); tebal(false);
  }
  rata('kiri');
  b.push(ESC, 0x64, Math.max(0, Math.min(10, opsi.umpan ?? 3))); // umpan kertas
  if (opsi.potong) b.push(GS, 0x56, 0x42, 0x00); // potong sebagian
  return Uint8Array.from(b);
}

/** Untuk aplikasi RawBT: tautan rawbt:base64,... */
export function keBase64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
