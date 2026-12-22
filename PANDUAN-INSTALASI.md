# Rysha Fams — Supabase + GitHub Pages (gratis)

> Paket ini sudah dirapikan agar hanya `cloud-v2.js` yang mengelola cloud. Versi sebelumnya menjalankan dua alur sekaligus: alur lama membaca `ruma_records` per akun, sementara alur keluarga memakai `ruma_family_records`. Perbedaan itu dapat membuat pasangan login berhasil tetapi edit tidak muncul pada ruang keluarga yang sama.

## Paket ini

- `index.html`: aplikasi keluarga dengan fitur transaksi, rekening/dompet, anggaran, transaksi rutin, utang/piutang, aset, tabungan, laporan, backup/restore.
- `cloud-v2.js`: login akun pribadi, undangan ruang keluarga, sinkronisasi record, antrean offline, Realtime dan polling cadangan.
- `manifest.webmanifest`, `sw.js`, `icons/`: aset PWA.
- `ruma-family-supabase-v2.sql`: schema baru dan fungsi RPC yang dipakai aplikasi. SQL membuat tabel baru; tidak menjatuhkan tabel `ruma_records`/`ruma_cloud_data` atau menghapus data lama.

## Sebelum mulai

- Terbitkan ulang seluruh file dari paket ini, termasuk `index.html`, `cloud-v2.js`, dan SQL. Jangan hanya mengganti satu file.
- Buat backup JSON dari aplikasi lama terlebih dahulu. Simpan privat; jangan masukkan ke repository publik.
- Periksa status cloud di Pengaturan. Untuk kedua akun, pastikan ID ruang aktif yang tampil sama. Nama ruang yang sama tidak cukup.
- Bila akun lama sudah punya data, jalankan impor record lama setelah ruang keluarga dibuat. Impor mengambil record lama milik akun yang sedang login; proses untuk akun pasangan juga bila akun itu punya data lama.

## 1. Pasang backend Supabase

1. Buka proyek Supabase yang sudah digunakan. Pastikan proyek masih aktif.
2. Masuk **SQL Editor → New query**.
3. Salin seluruh isi file `ruma-family-supabase-v2.sql` ke editor lalu jalankan sekali.
4. Pastikan hasil akhirnya menampilkan tabel `ruma_family_invites`, `ruma_family_members`, `ruma_family_records`, dan `ruma_families`, serta lima fungsi RPC.
5. Di **Project Settings → API**, catat **Project URL** dan **anon/public/publishable key**. Jangan pernah memasukkan `service_role` atau secret key ke aplikasi.
6. Di **Authentication → URL Configuration**, set Site URL dan Redirect URL ke alamat GitHub Pages yang nanti dibuat, misalnya `https://USERNAME.github.io/NAMA-REPO/`.
7. Untuk awal, atur konfirmasi email sesuai kebutuhan. Jika konfirmasi aktif, akun harus mengeklik tautan email sebelum login.

SQL menambahkan tabel workspace baru dan tidak menyentuh data lama. Setelah masuk ke ruang keluarga, tombol **Impor record lama** hanya mengimpor record aktif dari tabel lama `ruma_records` milik akun yang sedang login; tombstone dan tabel lama tetap ada. Data lama `ruma_cloud_data` tidak otomatis dicampur karena bentuk/asal datanya perlu dicocokkan agar tidak menghidupkan transaksi uji yang sebelumnya dihapus. Buat backup terlebih dahulu sebelum impor.

## 2. Terbitkan web gratis di GitHub Pages

Supabase tetap menjadi backend tunggal. GitHub Pages hanya menyajikan file web statis. Supabase Storage mengirim HTML sebagai teks, dan domain fungsi Supabase tanpa custom domain juga tidak mendukung respons HTML sebagai halaman; karena itu web/PWA perlu host statis terpisah. GitHub Pages gratis untuk repo publik.

1. Buat repository GitHub baru (misalnya `rysha-fams`) dan unggah isi folder `rysha-supabase-v2` ke root repo. Pastikan `index.html`, `cloud-v2.js`, `manifest.webmanifest`, `sw.js`, dan folder `icons` berada sejajar.
2. Buka **Settings → Pages**. Pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu Save.
3. Tunggu deploy selesai. Buka URL yang ditampilkan GitHub Pages. Aktifkan **Enforce HTTPS** jika pilihan tersedia.
4. Isi Project URL dan anon/publishable key di **Pengaturan & backup** aplikasi, lalu **Simpan konfigurasi**. Konfigurasi ini disimpan lokal di browser perangkat tersebut.

Repo Pages harus publik pada paket GitHub Free, jadi kode HTML/JavaScript aplikasi akan bisa dibaca publik. Data keluarga tetap dilindungi Supabase Auth dan RLS; konfigurasi browser hanya berisi anon/publishable key yang memang dirancang untuk klien dengan RLS.

## 3. Buat akun dan hubungkan pasangan

1. Di perangkat pertama, buka situs Pages. Masukkan Project URL dan anon key; isi email, password, dan nama tampilan; pilih **Daftar akun pribadi**. Verifikasi email bila diminta, lalu login.
2. Isi nama keluarga dan pilih **Buat ruang keluarga**.
3. Pilih **Buat kode undangan**. Kode berlaku 7 hari dan hanya dapat digunakan sekali. Kirim kode secara pribadi kepada pasangan.
4. Di perangkat kedua, buka situs Pages yang sama; daftarkan akun dengan email/password milik pasangan dan login. Masukkan kode lalu pilih **Gabung ruang keluarga**.
5. Keduanya memakai akun berbeda, tetapi memilih ruang keluarga yang sama. Pada **Pengaturan & backup**, cocokkan **ID ruang aktif** di kedua perangkat; nama ruang dapat sama untuk ruang yang berbeda. Jika ada lebih dari satu ruang, pilih ruang dengan ID yang sama pada dropdown **Ruang keluarga aktif**. Nama akun yang terakhir membuat/mengubah tiap transaksi tercatat di tabel transaksi dan tampil pada kolom “Diubah oleh”.

## 4. PWA

Gunakan Chrome/Edge pada HTTPS lalu pilih **Install app** atau **Tambahkan ke layar utama**. Service worker menyimpan kerangka aplikasi agar halaman dapat dibuka offline; operasi cloud memerlukan koneksi. Setelah mengganti versi, tutup aplikasi yang terpasang lalu buka kembali. Jika masih versi lama, hapus data situs/service worker untuk domain Pages lalu buka lagi.

## 5. Backup dan pemulihan

Gunakan **Unduh backup JSON** secara berkala dan simpan salinan di tempat aman. File backup memuat data keuangan keluarga, jadi jangan unggah ke repo publik. Tombol **Pulihkan backup** berlaku pada ruang/akun aktif. Hindari menghapus tabel atau record Supabase secara manual karena perangkat lain dapat mengirim antrean lama kembali.

## 6. Cara kerja sinkronisasi dan batas verifikasi

- Setiap record memakai ID unik, `revision`, pembuat/pengubah akun, dan tombstone soft-delete.
- Penulisan memakai RPC dengan revisi yang dibaca. Penulisan bersamaan ke record berbeda punya ID berbeda. Jika dua perangkat mengubah **record yang sama** dari revisi sama, perubahan kedua ditolak dan antreannya disimpan; pilih **Ambil dari cloud** hanya setelah mengunduh backup jika ingin membuang versi lokal yang konflik.
- Realtime aktif saat aplikasi terbuka; status koneksi dan ID ruang aktif tampil pada Pengaturan. Polling 60 detik dan retry saat kembali online menjadi cadangan. Perubahan hanya disebarkan di dalam **ID ruang keluarga yang sama**; ruang keluarga berbeda tetap terpisah walau namanya sama. Browser tertutup atau perangkat offline tidak dapat menerima update realtime sampai tersambung kembali.
- Aplikasi belum diuji pada dua akun/perangkat nyata atau terhadap proyek Supabase Anda. Sebelum dipakai dengan data penting, buat data uji terpisah dan verifikasi register/login, invite sekali pakai, tambah/edit/hapus, dua input simultan pada record berbeda, konflik edit record yang sama, backup/restore, offline/reconnect, dan PWA Android. Jangan anggap konflik multi-perangkat sudah terbukti aman sebelum pengujian itu lulus.

## Paket gratis

Supabase Free saat ini mencakup database 500 MB, hingga 50.000 MAU, 2 juta pesan Realtime/bulan dan 5 GB egress; proyek yang tidak aktif selama seminggu dapat dijeda. GitHub Pages tersedia gratis untuk repo publik. Kuota dan ketentuan provider dapat berubah, jadi cek [Supabase pricing](https://supabase.com/pricing) dan [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Gratis tidak berarti tanpa batas atau jaminan uptime.



