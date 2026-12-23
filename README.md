# Rysha Fams — prototype tampilan keluarga

Prototype ini mengikuti mockup Ringkasan, Transaksi, Anggaran, Rekening & Dompet, Transaksi Rutin, Utang & Piutang, Aset Keluarga, Target Tabungan, serta Laporan. Ringkasan menyatukan arus kas, pemasukan/pengeluaran, progres anggaran, kategori pengeluaran, transaksi terbaru, dan aktivitas keluarga dalam satu dashboard yang menyesuaikan desktop maupun HP. Palet terang/gelap, ikon kategori berwarna, ilustrasi lokal, kartu ringkasan, grafik batang, diagram donat, serta susunan responsif memakai aset lokal tanpa layanan visual berbayar.

## Yang tetap berfungsi

- Tambah, edit, dan hapus transaksi, rekening, anggaran, serta fitur aplikasi lain.
- Filter dan pencarian transaksi, ekspor CSV, backup/pulihkan, mode terang/gelap.
- Login Supabase, ruang keluarga, undangan, antrean offline, dan sinkronisasi Realtime tetap memakai `cloud-v2.js` yang sama.
- Ringkasan/grafik dihitung dari data aplikasi yang sudah ada. Tidak ada perubahan skema Supabase atau SQL.
- Status Realtime mengikuti status koneksi Supabase. Untuk transaksi cloud dengan metadata audit, aktivitas menampilkan nama akun pembuat/pengubah dan waktu pembaruan terakhir.
- Fondasi push Android/Chrome sudah disiapkan, tetapi membutuhkan konfigurasi Firebase Web, Supabase migration, Edge Functions, webhook, dan Cron sebelum tombol aktivasi dapat mengirim notifikasi. Lihat [PANDUAN-NOTIFIKASI.md](./PANDUAN-NOTIFIKASI.md).

## Batas prototype

- Foto anggota, koneksi bank otomatis, transfer antar rekening khusus, notifikasi push, dan riwayat lengkap setiap perubahan bukan bagian dari model data saat ini. Aktivitas menampilkan metadata terbaru per transaksi yang disediakan Supabase; data lokal lama tanpa metadata audit hanya bisa diringkas dari transaksi/anggota terkait, bukan dipastikan sebagai jejak edit.
- Angka pada komponen visual berasal dari transaksi, rekening, anggaran, dan tahun/periode aktif. Tidak ada data contoh yang ditambahkan otomatis.

Untuk dipublikasikan, unggah seluruh isi folder ini ke root repository Pages, termasuk `family-home.png`. SQL tidak perlu dijalankan ulang.
