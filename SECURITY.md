# Keamanan

Dokumen ini menjelaskan apa yang dilindungi, bagaimana, dan apa yang **harus Anda atur sendiri** di dasbor Supabase. Bagian terakhir jujur soal batasnya.

## Model ancaman dan pertahanannya

| Penyerang | Upaya | Pertahanan | Dibuktikan oleh |
|---|---|---|---|
| Orang asing (tanpa login) | Baca/ubah data lewat API Supabase | Hak `anon` dicabut dari semua tabel dan kolom. Fungsi yang boleh dipanggil anon dibatasi daftar putih: `lynk_payment`, `public_plans`, dan 3 fungsi menu QR (`public_menu`, `place_self_order`, `self_order_status`) | `pentest.mjs` bagian 1-2 |
| Pengguna usaha lain | Baca/ubah data usaha Anda (IDOR) | RLS per `business_id` di semua tabel; semua fungsi memeriksa keanggotaan; pesan galat sama untuk "tidak ada" dan "bukan milik Anda" | bagian 3-4 |
| Kasir nakal | Lihat modal/laba, ubah harga, curang di kas, beri diskon besar, palsukan log | Kolom modal dan laba tidak bisa dibaca langsung; tulis kas hanya lewat fungsi berjejak; batas diskon kasir; log hanya bisa ditulis sistem | bagian 5 |
| Admin nakal | Naikkan diri jadi pemilik, undang admin lain, usir pemilik | Hanya pemilik yang mengubah peran dan mengundang admin; pemilik tidak bisa dikeluarkan; satu pemilik per usaha (indeks unik) | bagian 8 |
| Penebak kode undangan | Brute force | Kode 80 bit, sekali pakai, kedaluwarsa 72 jam, hanya hash tersimpan, 10 percobaan salah per jam per akun | bagian 8 |
| Penyerang angka | `NaN`, `Infinity`, negatif, overflow, qty pecahan | `num_ok()` di semua fungsi dan `CHECK` di semua kolom angka. Tanpa ini, satu panggilan `adjust_stock('NaN')` menjadikan stok `NaN` | bagian 6 |
| Penyerang transaksi | Ubah harga/total dari klien, replay, bajak kunci idempoten, minus stok | Harga selalu dibaca dari database; kunci idempoten dibatasi per usaha + advisory lock; tabel transaksi append-only | bagian 7 |
| Penyerang SQL/XSS | Injeksi lewat teks | Semua query berparameter; React meng-escape; CSP dengan nonce memblokir skrip sisipan | bagian 10, `tim-keamanan.js` |
| Penyerang web | Clickjacking, sniffing, open redirect, cookie palsu | `frame-ancestors 'none'`, `nosniff`, HSTS, Referrer/Permissions-Policy; cookie usaha aktif selalu dicocokkan dengan keanggotaan | `tim-keamanan.js` |
| Penyerang berkas impor | Bom kompresi xlsx, berkas raksasa, rumus/teks berbahaya, kirim dari situs lain, kasir mengimpor | Berkas maks 1 MB; kerangka ZIP diperiksa tanpa dibuka (isi terurai maks 25 MB, 200 bagian); maks 2.000 baris; Origin harus sama dengan Host; hanya pemilik/admin; database memeriksa ulang tiap baris, atomik, maks 500 baris per panggilan; nama berawalan `=` hanya jadi teks (ekspor sudah menetralkannya) | `impor.js`, `pentest.mjs` bagian 12 |
| Pencuri perangkat / akun lain di perangkat sama | Membaca halaman atau antrean offline akun sebelumnya | Cache hanya `/` dan `/jual`; tidak pernah menyimpan `/api`, `/auth`, atau permintaan data; antrean per akun dan tidak dikirim oleh akun lain; cache dibersihkan saat keluar atau ganti akun; keluar dengan antrean meminta konfirmasi | `offline.js` |
| Penyalahguna langganan | Ubah masa coba/paket sendiri, ulangi masa coba dengan hapus-buat usaha, kirim webhook palsu, tulis saat langganan habis | Kolom langganan tidak bisa diupdate klien; masa coba hanya untuk usaha pertama dan dicatat permanen (`trial_used`); webhook memakai rahasia (hash di database, gagal-tertutup); pembayaran tak pasti masuk antrean manual; pemicu menolak tulis saat berakhir | `pentest.mjs` bagian 13 |
| Penyalahguna retur/hapus | Retur berlebih atau ganda, retur oleh kasir, hapus usaha orang lain atau lewat DELETE langsung | Hanya pemilik/admin; jumlah dikunci per baris dan dibatasi sisa nota; kunci idempoten; hapus usaha hanya pemilik + ketik nama persis; riwayat retur tidak bisa diubah/dihapus kecuali ikut usahanya | `run.mjs` |
| Rantai pasok | Dependensi rentan | `npm audit` = 0 kerentanan (override `uuid`) | `npm audit` |

## Menjalankan pengujian

```
npm run test:semua     # typecheck + 837 tes database + 383 tes penetrasi + 85 tes unit (tanpa akun Supabase)
npm run test:e2e       # 448 pemeriksaan di browser terhadap Supabase tiruan (butuh playwright, lihat jalankan.sh)
```

## WAJIB diatur di dasbor Supabase (tidak bisa dilakukan lewat kode)

1. **Authentication → Providers → Email**: nyalakan *Confirm email* untuk produksi; panjang sandi minimal 8-10; nyalakan *Leaked password protection* bila tersedia (paket Pro).
2. **Authentication → Rate Limits**: biarkan bawaan atau perketat (login, daftar, kirim ulang email).
3. **Authentication → Attack Protection**: nyalakan **CAPTCHA** (hCaptcha/Turnstile) agar pendaftaran massal dan tebak sandi tidak mudah.
4. **Authentication → URL Configuration**: isi Site URL produksi; Redirect URLs hanya alamat Anda sendiri (tanpa wildcard luas), termasuk `https://domain-anda/auth/callback` (dipakai tautan lupa sandi).
   Nyalakan juga *Secure password change* (Providers → Email) agar ganti sandi meminta login ulang baru.
5. **Authentication → Multi-Factor**: sarankan MFA untuk akun pemilik.
6. **Database → Backups**: nyalakan backup harian (Pro) atau jadwalkan `pg_dump`. Tes pulihkan sekali.
7. **Project Settings → API**: jangan pernah menaruh `service_role key` di aplikasi, repo, atau variabel `NEXT_PUBLIC_*`. Aplikasi ini hanya memakai anon key.
8. **Database → Advisors → Security**: jalankan dan pastikan tidak ada peringatan baru setelah Anda mengubah skema.
9. **Logs**: pantau lonjakan error 401/403 dan percobaan `accept_invite`.

## Batas yang jujur

- Pengujian dijalankan di PostgreSQL in-memory (PGlite) dan Supabase **tiruan**, bukan proyek Supabase asli. Perilaku RLS dan hak akses adalah Postgres sungguhan, tetapi lapisan PostgREST/GoTrue Supabase tidak ikut teruji. Ulangi uji coba manual di proyek Anda (lihat daftar di README).
- Tes konkurensi sejati (dua kasir menjual stok terakhir bersamaan) tidak bisa dijalankan di PGlite (satu koneksi). Perlindungannya mengandalkan `SELECT ... FOR UPDATE` dan advisory lock; uji beban di staging sebelum dipakai ramai.
- Tidak ada pembatasan laju (rate limit) di tingkat aplikasi selain batas undangan dan bawaan Supabase Auth. Untuk lalu lintas besar, pasang WAF/CDN di depan aplikasi.
- Token sesi disimpan di cookie yang dapat dibaca skrip (perilaku `@supabase/ssr` agar klien bisa memanggil API). Pertahanannya adalah CSP berbasis nonce; jangan menambah skrip pihak ketiga tanpa memperbarui CSP.
- Stylesheet font dimuat dari Google Fonts (diizinkan di CSP). Untuk privasi penuh, host font sendiri.
- Ini bukan pengganti audit independen. Sebelum menyimpan data sensitif dalam jumlah besar, minta pentest pihak ketiga terhadap proyek Supabase dan domain produksi Anda.
- Webhook lynk.id belum diuji dengan pembayaran nyata. Sampai satu pembayaran uji berhasil, anggap aktivasi otomatis belum terbukti; pembayaran yang tidak cocok selalu masuk antrean manual, tidak pernah diaktifkan menebak-nebak.
- Hapus usaha benar-benar permanen. Cadangan (backup) Supabase yang Anda nyalakan masih berisi data lama sampai masa simpannya habis; sebutkan di kebijakan privasi bila relevan.
- Pembelian yang sudah dibayar tidak bisa dibatalkan (koreksi lewat atur stok).
- Antrean offline disimpan di IndexedDB tanpa enkripsi. Siapa pun yang menguasai perangkat yang tidak terkunci dapat melihat isi antrean (nama barang dan jumlah, tanpa modal). Kunci layar perangkat kasir. Antrean hilang bila data situs dihapus sebelum terkirim.
- Penjualan offline memakai harga lokal; server tetap menentukan harga akhir, sehingga struk lokal bisa berbeda dari nota resmi (ditandai Perlu dicek).
- Pembacaan xlsx memakai pustaka `exceljs` di server; bom kompresi ditolak lewat pemeriksaan kerangka ZIP, tetapi berkas xlsx tetap tidak tepercaya. Jangan menaikkan batas ukuran tanpa menguji memori server.


**Izin kamera:** header `Permissions-Policy` mengizinkan kamera hanya untuk situs ini sendiri (`camera=(self)`), dipakai khusus scan barcode. Mikrofon, lokasi, dan lainnya tetap diblokir. Gambar kamera diproses di perangkat dan tidak dikirim ke server.


## Menu QR (permukaan anonim yang disengaja)
Menu QR adalah satu-satunya fitur tempat orang tanpa akun menulis data. Mitigasi: (1) anon hanya bisa memanggil 3 fungsi, tidak ada akses tabel; (2) `place_self_order` hanya menulis ke antrean `self_orders`, tidak ke penjualan, stok, atau kas, dan harga selalu dari database; (3) semua masukan divalidasi di server (jumlah bulat 1-50, maks 30 menu, panjang teks, karakter meja, barang bukan bahan baku/tidak disembunyikan, usaha harus berlangganan aktif); (4) kunci pesanan acak mencegah dobel kirim; (5) pembatas 20 pesanan/menit, 80 menunggu, 3 per meja per usaha; (6) tautan acak 10 karakter yang bisa diganti kapan saja. **Risiko sisa**: orang yang memegang QR bisa memenuhi antrean (gangguan, bukan kebocoran data); penanganannya manual lewat Bersihkan antrean atau Buat tautan baru. Pembatas bersifat per usaha, bukan per IP (database tidak melihat IP); pembatasan per IP perlu dipasang di CDN atau WAF.

## Cetak Bluetooth
Teks dari pengguna (nama usaha, barang, catatan) dibersihkan sebelum jadi perintah printer: karakter kendali dibuang sehingga tidak ada yang bisa menyuntikkan perintah ESC/POS (diuji). Web Bluetooth hanya aktif atas ketukan pengguna dan pilihan printer manual; tidak ada pemindaian otomatis. Tidak ada data yang dikirim ke server untuk mencetak.

## Absensi dan komisi
Jam masuk/pulang diambil dari jam server di dalam fungsi database, tidak bisa dikirim dari klien; tabel absensi dan persen komisi tidak bisa ditulis langsung (hanya lewat fungsi). Karyawan hanya bisa mencatat untuk dirinya; perbaikan dan penghapusan hanya pemilik/admin dan tercatat di jejak aktivitas. Risiko sisa: titip absen (orang lain memakai akun/HP rekan) tidak bisa dicegah tanpa verifikasi lokasi atau wajah, yang sengaja tidak dibuat.

## Laporan akuntan, prive, dan modal
Laporan akuntan (`rpt_akuntan`) dan neraca hanya bisa dipanggil pemilik dan admin usaha itu sendiri; kasir, orang luar, dan anonim ditolak di database (diuji di tes penetrasi), dan rute unduhan memeriksa peran lagi (403). Rentang tanggal dibatasi 400 hari dan bulan divalidasi ketat sebelum dipakai. Prive dan setoran modal dicatat lewat fungsi `record_cash` yang sama dengan kas lain (tabel kas tidak bisa ditulis langsung; kategori Prive dan Setoran modal ditolak untuk kasir di database, penulisannya diseragamkan agar tidak bisa dihindari dengan huruf besar/kecil, dan semuanya tercatat di Jejak aktivitas). Teks dari data pengguna di file Excel diberi apostrof bila berawalan rumus agar tidak dijalankan Excel.

## Saldo pelanggan
Tabel riwayat saldo tidak bisa ditulis langsung oleh siapa pun (hanya dibaca anggota usaha); semua perubahan lewat fungsi database yang memeriksa keanggotaan, jumlah (tolak NaN, minus, di luar 1.000 sampai 100.000.000), akun, dan pelanggan milik usaha yang sama. Saldo dihitung dari riwayat dengan baris pelanggan dikunci, jadi dua pemakaian bersamaan tidak bisa memakai saldo yang sama dua kali. Jumlah yang dipakai ditentukan server, bukan dikirim klien. Kasir tidak bisa menarik saldo, dan hanya bisa memakai saldo untuk nota yang baru dibuat. Pembatalan nota mengembalikan saldo sekali saja (pemicu database). Retur sebagian nota berbayar saldo ditolak agar tidak mengeluarkan uang tunai yang tidak pernah masuk. Setiap top-up, pemakaian, dan penarikan tercatat di Jejak aktivitas. Batasan: tidak ada kode voucher atau masa berlaku; pembatasan 'kasir 15 menit' memakai jam server.

## Hak akses per fitur
Izin kasir (batal, stok, laporan) disimpan di kolom anggota yang tidak bisa ditulis langsung; hanya pemilik yang bisa mengubahnya lewat `set_izin` (admin, kasir, orang luar, dan anonim ditolak; nama izin divalidasi; hanya untuk anggota berperan kasir). Pemeriksaan di fungsi database (batalkan nota, retur, atur stok, opname, laba rugi, ringkasan laporan) memakai `has_izin`, yang selalu mencocokkan usaha milik data yang disentuh, jadi izin di satu usaha tidak berlaku di usaha lain. Izin dihapus otomatis bila peran anggota berubah. Perubahan izin tercatat di Jejak aktivitas. Migrasi mengganti pemeriksaan peran di fungsi lama secara otomatis dan berhenti dengan galat bila polanya tidak ditemukan, sehingga tidak ada fungsi yang diam-diam tetap tanpa izin. Batasan: arus kas total tidak punya pemeriksaan peran di database sejak awal (hanya disembunyikan di layar).

## Pengingat WhatsApp
Halaman hanya untuk pemilik dan admin dan hanya membaca data yang sudah bisa dilihat peran itu; tidak ada tabel atau fungsi baru. Pesan dibuat di server lalu dibuka lewat tautan wa.me di tab baru dengan `noopener`; isi pesan di-encode sebagai bagian URL, dan nama dari data pengguna ditampilkan sebagai teks biasa. Tidak ada pengiriman otomatis dan tidak ada kunci layanan pihak ketiga yang disimpan.
