/**
 * Mengubah pesan error teknis menjadi kalimat yang dipahami pengguna.
 * Pesan dari fungsi database kita sudah berbahasa Indonesia dan diteruskan apa adanya.
 */
export function terjemahError(e: { message?: string } | null | undefined, fallback = 'Belum berhasil. Coba lagi.'): string {
  const m = (e?.message ?? '').trim();
  if (!m) return fallback;
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout/i.test(m)) {
    return 'Tidak bisa terhubung ke internet. Periksa sinyal lalu coba lagi. Isian Anda masih tersimpan di layar.';
  }
  if (/jwt|not authenticated|refresh token/i.test(m)) return 'Sesi Anda habis. Muat ulang halaman lalu masuk lagi.';
  if (/permission denied|row-level security/i.test(m)) return 'Anda tidak punya izin untuk tindakan ini.';
  if (/duplicate key|already exists/i.test(m)) return 'Data itu sudah ada.';
  if (/violates|constraint|syntax|relation|column|function|schema/i.test(m)) return fallback;
  return m;
}
