// Pengirim data ke printer thermal lewat Web Bluetooth (BLE). Hanya jalan di Chrome/Edge (Android, Windows, Mac, Linux)
// lewat HTTPS atau localhost, dan harus dipicu ketukan pengguna. iPhone/iPad dan Firefox tidak mendukung.
const LAYANAN = [
  '000018f0-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000fee7-0000-1000-8000-00805f9b34fb', '0000ae30-0000-1000-8000-00805f9b34fb',
];

/* eslint-disable @typescript-eslint/no-explicit-any */
let sambungan: { device: any; char: any } | null = null;

export const btDidukung = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator && typeof window !== 'undefined' && window.isSecureContext;

async function cariTulis(device: any) {
  const server = await device.gatt.connect();
  const layanan = await server.getPrimaryServices();
  for (const l of layanan) {
    const cs = await l.getCharacteristics();
    const c = cs.find((x: any) => x.properties.write || x.properties.writeWithoutResponse);
    if (c) return c;
  }
  throw new Error('Printer ini tidak punya jalur cetak Bluetooth yang dikenali. Coba lewat aplikasi RawBT.');
}

async function dapatkan(): Promise<any> {
  if (sambungan?.device?.gatt?.connected) return sambungan.char;
  if (sambungan?.device) { // perangkat yang sudah dipilih tadi: sambung ulang tanpa memilih lagi
    try { const char = await cariTulis(sambungan.device); sambungan.char = char; return char; } catch { sambungan = null; }
  }
  const device = await (navigator as any).bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: LAYANAN });
  device.addEventListener?.('gattserverdisconnected', () => { if (sambungan && sambungan.device === device) sambungan.char = null; });
  const char = await cariTulis(device);
  sambungan = { device, char };
  return char;
}

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function cetakBT(data: Uint8Array): Promise<void> {
  if (!btDidukung()) throw new Error('Browser ini tidak mendukung Bluetooth langsung. Pakai Chrome di Android atau komputer, atau cetak lewat aplikasi RawBT.');
  let char: any;
  try { char = await dapatkan(); } catch (e) {
    const m = String((e as Error)?.message ?? '');
    if ((e as Error)?.name === 'NotFoundError' || /cancel|chooser/i.test(m)) throw new Error('Pemilihan printer dibatalkan.');
    if ((e as Error)?.name === 'SecurityError') throw new Error('Bluetooth diblokir. Izinkan Bluetooth untuk situs ini di pengaturan browser.');
    throw new Error(m.includes('RawBT') ? m : 'Tidak bisa tersambung ke printer. Pastikan printer menyala, dekat, dan tidak sedang dipakai aplikasi lain.');
  }
  const tulis = (v: Uint8Array) => (char.properties.writeWithoutResponse && char.writeValueWithoutResponse ? char.writeValueWithoutResponse(v) : char.writeValue(v));
  let maju = 0; // byte yang sudah diterima printer; kalau paket besar ditolak, lanjut dari sini dengan paket kecil (tanpa mencetak ganda)
  async function kirim(ukuran: number) {
    while (maju < data.length) { await tulis(data.slice(maju, maju + ukuran)); maju = Math.min(data.length, maju + ukuran); await tidur(25); }
  }
  try { await kirim(100); } catch {
    try { await kirim(20); } catch { sambungan = null; throw new Error('Data terputus saat dikirim ke printer. Cek kertas dan koneksi lalu coba lagi. Bila sebagian struk sudah keluar, jangan cetak ulang dari awal.'); }
  }
}
