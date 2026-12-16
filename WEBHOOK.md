# Lembar Cerita • V6 • Webhook Discord

## Upgrade dari V5

Ganti isi proyek GitHub lama dengan ISI folder LC-Staff-V6. Pastikan api, lib, public dan package.json sejajar. Pertahankan seluruh pengaturan lama termasuk PUBLIC_URL, DATABASE_URL dan callback Discord. Dua kolom tambahan dibuat otomatis pada lc_apps. Akun database perlu izin ALTER TABLE. Lamaran lama tidak dikirim massal.

## Discord

1. Buat kanal privat #lamaran-staff yang hanya dapat dibaca tim seleksi. Di pengaturan kanal → Integrasi → Webhooks buat webhook dan salin URL. Kanal ini menerima nama, usia, Discord, waktu aktif, posisi dan jawaban lengkap.
2. Buat webhook lain di #hasil-seleksi yang bisa dibaca pelamar. Status, posisi dan semua detail undangan wawancara terlihat oleh semua pembaca kanal. Pesan pribadi dan kode cek tetap di portal. Ini pesan kanal, bukan DM.
3. Aktifkan Developer Mode di Discord → Advanced. Klik kanan role tim rekrutmen dan salin Role ID. Untuk pengguna tertentu salin User ID. Pastikan role dapat disebut di kanal admin dan anggota punya akses. Notifikasi perangkat mengikuti pengaturan Discord masing-masing.
4. Simpan nilai berikut di Vercel → Settings → Environment Variables → Production. Gunakan URL webhook Discord standar dari kanal teks, tanpa tanda kutip. Masukkan ID angka saja, pisahkan beberapa ID dengan koma. Isi minimal satu dari dua pilihan ID admin.

| Nama | Isi |
| --- | --- |
| DISCORD_WEBHOOK_ADMIN | URL webhook privat lamaran |
| DISCORD_WEBHOOK_HASIL | URL webhook pengumuman hasil |
| ADMIN_ROLE_IDS | ID role admin |
| ADMIN_USER_IDS | ID pengguna admin, opsional jika sudah memakai role |

Jangan unggah URL webhook ke repositori atau chat. Jangan gunakan webhook kanal publik untuk lamaran. Pilih Redeploy pada deployment terbaru.

## Uji dan pemulihan

Daftar memakai akun uji. Cek tag admin, lalu ubah status ke Wawancara. Pastikan akun uji ditandai di kanal hasil. Setiap perubahan status termasuk kembali ke Menunggu mengirim pemberitahuan. Mengubah catatan saja tidak mengirim ping baru. Masuk ke Admin dan pilih nama untuk melihat status kirim. Jika gagal, periksa URL dan izin, perbaiki konfigurasi, redeploy dan pilih Kirim ulang. Bila waktu permintaan habis, cek kanal dahulu karena pesan mungkin sudah masuk. Muat ulang daftar setelah satu menit jika masih dalam proses. Kegagalan Discord tidak menghapus lamaran atau keputusan.
