# Panduan menjual aplikasi ini

Langkah dari nol sampai bisa menerima pelanggan berbayar. Kerjakan berurutan.

## 1. Siapkan Supabase
1. Buat proyek Supabase. Di SQL Editor jalankan **berurutan**: `0001_init`, `0002_keamanan_tim_pembelian`, `0003_impor_produk`, `0004_langganan`, `0005_retur`, `0006_hapus_usaha_perbarui_produk`, `0007_performa`, `0008_laba_rugi_crm`, `0009_paket_cafe`, `0010_open_bill`, `0011_varian_tambahan`, `0012_resep_bahan`, `0013_grosir`, `0014_opname_retur_beli`, `0015_kedaluwarsa`, `0016_promo`, `0017_dapur_pisah_bill`, `0018_harga_pelanggan`, `0019_pesanan_dp`, `0020_pengiriman_faktur`, `0021_po_pemasok`, `0022_logo_struk`, `0023_multi_cabang`, `0024_neraca`, `0025_pesanan_langganan`, `0026_qr_menu`, `0027_paket_bundle`, `0028_absensi_komisi`, `0029_prive_akuntan`, `0030_batasi_prive`, `0031_saldo_pelanggan`, `0032_izin_fitur`.
2. Authentication → URL Configuration: isi Site URL produksi dan Redirect URLs `https://domain-anda/auth/callback`. Nyalakan *Secure password change*, *Confirm email*, dan CAPTCHA (lihat `SECURITY.md`).

## 2. Deploy (mis. Vercel) dan isi variabel lingkungan
Lihat `.env.example`. Yang wajib: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `LYNK_WEBHOOK_TOKEN` (acak, minimal 24 karakter, contoh: `openssl rand -hex 24`), `NEXT_PUBLIC_SITE_URL`. Isi juga `NEXT_PUBLIC_NAMA_APLIKASI`, `NEXT_PUBLIC_NAMA_PENYELENGGARA`, `NEXT_PUBLIC_EMAIL_KONTAK`, `NEXT_PUBLIC_WA_ADMIN` (format 62812…).

## 3. Jadikan diri Anda pengelola platform
Di SQL Editor (jalankan sebagai admin proyek), setelah Anda mendaftar di aplikasi:
```sql
-- rahasia webhook: simpan HASH-nya (sha256), bukan tokennya
insert into public.platform_settings (key, value)
values ('webhook_hash', encode(sha256(convert_to('ISI_LYNK_WEBHOOK_TOKEN', 'UTF8')), 'hex'))
on conflict (key) do update set value = excluded.value;

insert into public.platform_admins (user_id) select id from auth.users where email = 'email-anda@contoh.id';
```
Setelah itu menu **Pengelola platform** muncul di Lainnya (`/admin`).

## 4. Buat produk di lynk.id
Buat 4 produk: Usaha 1 bulan (Rp49.000), Usaha 1 tahun (Rp490.000), Bisnis 1 bulan (Rp99.000), Bisnis 1 tahun (Rp990.000). Di `/admin` → Paket, isi tautan lynk tiap paket (harga dapat diubah di sana, nominal harus tepat sama dan unik per paket agar aktivasi otomatis cocok).

## 5. Pasang webhook lynk.id
Di pengaturan lynk.id isi URL webhook: `https://domain-anda/api/lynk?token=ISI_LYNK_WEBHOOK_TOKEN`. Pelanggan **harus membayar dengan email yang sama** dengan akunnya.

**Wajib: lakukan satu pembayaran uji.** Format kiriman lynk.id tidak terdokumentasi publik, jadi pembacaannya dibuat longgar. Bila pembayaran uji tidak aktif otomatis, buka `/admin` → antrean pembayaran, lihat apa yang masuk, lalu sesuaikan `lib/lynk.ts` (fungsi `ekstrak`). Sampai terbukti, aktivasi manual di `/admin` selalu bisa dipakai.

## 6. Halaman hukum dan harga
`/syarat` dan `/privasi` adalah **templat**. Minta pengacara memeriksanya, terutama kebijakan refund (bawaan: tidak ada pengembalian dana otomatis, itu keputusan bisnis Anda), batas tanggung jawab, dan UU PDP. Teks batas paket di halaman harga mengikuti tabel `plan_limits`.

## 7. Cek sebelum membuka pendaftaran
- Daftar akun baru, pastikan masa coba 14 hari muncul dan banner langganan benar.
- Paksa masa coba habis (`update public.businesses set trial_ends = now() - interval '1 day'`), pastikan mode baca-saja berlaku, lalu aktivasi lewat pembayaran uji.
- Coba hapus usaha uji, unduh cadangan lengkap, retur sebagian, impor pembaruan produk.
- Nyalakan backup Supabase dan uji pulihkan sekali.

## Yang jujur belum ada
Notifikasi push/email, transfer kepemilikan usaha, multi-cabang, cetak thermal langsung via Bluetooth, penagihan berulang otomatis (pelanggan membayar lagi tiap periode; sistem hanya menambah masa aktif), dan pengujian di Supabase/lynk.id asli.
