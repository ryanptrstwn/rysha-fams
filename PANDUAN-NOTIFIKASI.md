# Persiapan notifikasi Rysha Fams

Notifikasi sengaja belum aktif sampai Firebase dan Supabase dikonfigurasi. Semua transaksi tetap berada di Supabase; FCM hanya menjadi pengantar notifikasi. Teks notifikasi transaksi tidak menyertakan nominal atau deskripsi untuk menjaga privasi layar kunci.

## Perilaku yang disiapkan

- Perangkat Android/komputer meminta izin secara eksplisit lewat tombol **Aktifkan di perangkat ini** pada Pengaturan. Tiap perangkat perlu mengaktifkannya sendiri.
- Saat pengguna lain menambah atau mengubah transaksi cloud, perangkat yang telah mendaftar menerima push. Perangkat milik pencatat perubahan tidak diberi notifikasi untuk perubahan yang dibuatnya sendiri.
- Jadwal rutin memiliki tanggal jatuh tempo berikutnya. Pengingat dikirim sehari sebelumnya sekitar pukul 08.00 WIB. Setelah tombol **Catat** digunakan, tanggal berikutnya maju sesuai frekuensi mingguan, bulanan, atau tahunan.
- Jadwal lama yang belum memiliki tanggal perlu diedit sekali untuk menentukan jatuh tempo berikutnya.

## Langkah konfigurasi

1. Buat atau pilih proyek Firebase, daftarkan aplikasi Web, aktifkan Cloud Messaging, lalu buat Web Push certificate/VAPID key. Salin nilai konfigurasi Web publik ke `firebase-config.js`. Jangan masukkan service-account private key ke file website.
2. Di Supabase SQL Editor, jalankan `ruma-push-notifications.sql` satu kali. Ini hanya menambah tabel token perangkat dan catatan pengingat; tidak mengganti tabel transaksi.
3. Tambahkan secret di Supabase Dashboard → **Edge Functions → Secrets**: `FCM_SERVICE_ACCOUNT_JSON` (isi lengkap JSON service-account Firebase), `PUSH_WEBHOOK_SECRET`, dan `PUSH_CRON_SECRET`. Buat dua nilai acak berbeda untuk secret webhook dan Cron; jangan masukkan nilai rahasia ini ke GitHub atau chat. Supabase menyediakan pengelolaan secret khusus untuk Edge Functions.

4. Deploy dua fungsi dari folder `supabase/functions`: `send-family-push` dan `send-due-reminders`. Dari PowerShell, buka folder prototype hasil ekstrak ZIP lalu jalankan:

   ```powershell
   npx supabase login
   npx supabase link --project-ref xhxxdbjacgzvugjracgy
   npx supabase functions deploy send-family-push --no-verify-jwt
   npx supabase functions deploy send-due-reminders --no-verify-jwt
   ```

   CLI perlu login dengan personal access token Supabase. Bila diminta, token dapat dibuat dari pengaturan akun Supabase. Keduanya memeriksa secret khusus pada header; jangan hapus pemeriksaan tersebut.

5. Buat Database Webhook pada tabel `ruma_family_records`, event `INSERT` dan `UPDATE`, URL `https://xhxxdbjacgzvugjracgy.supabase.co/functions/v1/send-family-push`, header `x-push-webhook-secret: {PUSH_WEBHOOK_SECRET}`.
6. Jadwalkan `send-due-reminders` setiap hari pukul 01:00 UTC/08:00 WIB lewat Supabase Cron. Panggilan harus menyertakan header `x-push-cron-secret: {PUSH_CRON_SECRET}`. Simpan URL/secret Cron di Supabase Vault, bukan di file publik.
7. Setelah backend siap, unggah file frontend ke GitHub Pages. Login di tiap perangkat, buka Pengaturan, lalu tekan **Aktifkan di perangkat ini** dan izinkan notifikasi Chrome.

## Catatan

- Push memerlukan HTTPS dan izin notifikasi Android. Chrome dapat menampilkan push saat halaman tidak dibuka, tetapi Android dapat menunda notifikasi karena penghemat baterai atau jaringan.
- FCM web memerlukan konfigurasi web publik dan VAPID key; keduanya boleh berada di file frontend. Service-account private key tidak boleh.
- Supabase Cron dan Edge Functions memakai kuota proyek Supabase; FCM mengirim push. Periksa Usage agar tetap pada paket gratis.
- Paket ini tidak mengubah proyek Supabase secara langsung. SQL, webhook, secrets, dan Cron perlu dipasang di Dashboard sesuai langkah di atas.
