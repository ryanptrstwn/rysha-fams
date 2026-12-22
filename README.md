# Rysha Fams — versi sinkronisasi keluarga

Paket ini mempertahankan aplikasi pencatatan keluarga dari arsip yang diberikan dan memperbaiki pemilihan alur cloud. `index.html` sebelumnya memuat sinkronisasi lama per akun sekaligus memuat `cloud-v2.js` untuk ruang keluarga bersama. Keduanya menargetkan tabel berbeda. Versi ini menghapus jalur lama sehingga perubahan dikirim ke ruang keluarga bersama dan diterima melalui Supabase Realtime.

## Cara memakai

1. Buka `PANDUAN-INSTALASI.md` dan buat backup dari versi lama.
2. Terbitkan semua file paket ke hosting HTTPS. Panduan memakai GitHub Pages.
3. Jalankan `ruma-family-supabase-v2.sql` di Supabase SQL Editor.
4. Buat/login akun masing-masing, buat satu ruang keluarga, lalu buat dan gunakan kode undangan.
5. Pastikan kedua perangkat menampilkan ID ruang aktif yang sama. Buat transaksi uji dari satu perangkat dan lihat perangkat lain saat aplikasinya terbuka.
6. Impor data lama melalui tombol yang tersedia, hanya setelah backup.

## Pilihan backend

Supabase paling cocok untuk aplikasi ini karena paket sudah menggunakan Supabase Auth, PostgreSQL, Row Level Security, fungsi transaksi dengan pemeriksaan revisi, dan Realtime. Firebase juga mendukung listener realtime dan offline, tetapi akan memerlukan pemindahan skema, login, aturan akses, dan alur konflik. Jadi mengganti provider saat ini menambah pekerjaan tanpa manfaat yang jelas untuk dua pengguna.

Data Supabase hanya tersinkron saat perangkat terhubung internet. Realtime menyebarkan perubahan ketika aplikasi terbuka; aplikasi mengecek ulang saat kembali online dan memakai polling cadangan. Perubahan serentak pada record yang sama ditandai konflik agar satu edit tidak diam-diam menimpa edit lain.

Jangan unggah backup ke repo publik. Kunci `publishable/anon` boleh berada di aplikasi web yang memakai RLS; jangan pernah memakai `service_role` atau secret key.
