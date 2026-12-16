# Lembar Cerita Roleplay • Rekrutmen Vercel
**Mulai dari [V9.md](V9.md) untuk upgrade dari V8.**
Upgrade V8 — Buka Admin → Kelola posisi. Lihat POSISI.md untuk petunjuk.
Lihat V7.md untuk jadwal, penghapusan, dan upgrade V6.
Untuk upgrade V5 dan pengaturan Discord, baca [WEBHOOK.md](WEBHOOK.md) terlebih dahulu.

## 1. Deploy

Ekstrak ZIP. Buka folder hasil ekstraksi yang memuat package.json, vercel.json, api dan public. Upload ISI folder ini ke repositori GitHub pribadi lalu impor lewat https://vercel.com/new . Pilih Other, Root Directory berisi package.json, Output Directory public. Biarkan perintah instalasi otomatis dan build kosong. Deploy pertama menampilkan halaman dengan login belum aktif.

Alternatif Windows tanpa GitHub, instal Node.js 24 dan buka PowerShell di folder LC-Staff-V9. Jalankan:

    npx vercel@latest login
    npx vercel@latest --prod

## 2. Database

Hubungkan Neon Postgres di Marketplace Vercel ke proyek Production atau buat database di https://console.neon.tech . Pastikan DATABASE_URL berisi connection string Neon PostgreSQL lengkap, termasuk sslmode=require. Gunakan database khusus dengan izin membuat tabel. Aplikasi membuat lc_apps dan lc_sessions saat API pertama kali dipakai. Database SQLite V4 lama tidak ikut dipindahkan.

## 3. Discord dan Vercel

Salin domain Production tetap di Settings → Domains. Contoh https://lc-staff.vercel.app . Hindari URL preview per deployment.

Buka https://discord.com/developers/applications → aplikasi kamu → OAuth2 → Redirects. Tambahkan alamat ini dengan domainmu dan simpan. Pertahankan bagian ?route=callback.

    https://lc-staff.vercel.app/api/staff?route=callback

Di Vercel → Settings → Environment Variables, atur untuk Production:

| Nama | Isi |
| --- | --- |
| PUBLIC_URL | https://lc-staff.vercel.app (ganti dengan domainmu, tanpa garis miring akhir) |
| DATABASE_URL | URL koneksi Neon dari langkah 2, jangan buat duplikat bila sudah ada |
| DISCORD_CLIENT_ID | Client ID aplikasi Discord |
| DISCORD_CLIENT_SECRET | Client Secret OAuth2, bukan token bot |
| ADMIN_PASSWORD | Kata sandi unik minimal 14 karakter |

Simpan rahasia hanya di Vercel. Jangan masukkan ke HTML, GitHub, atau chat. Jalankan Redeploy pada Deployments setelah mengubah variabel. Gunakan domain yang sama persis saat mengakses website.

## 4. Uji sebelum membagikan

Buka /api/staff?route=me di domain utama. ready true berarti konfigurasi terbaca dan inisialisasi database berhasil. Uji login Discord untuk memastikan kredensial dan callback diterima. Masukkan lamaran contoh. Di menu Admin, masuk dengan ADMIN_PASSWORD, pilih pelamar, isi keputusan dan simpan. Cek Lamaran saya dari akun tersebut. Status Ditolak mengizinkan pendaftaran ulang.

Jika muncul 503, cek DATABASE_URL, izin membuat tabel dan log Functions. Jika login kembali ke halaman awal, periksa kecocokan domain, callback serta Client Secret. Sesi admin berlaku 1 jam dan pelamar 8 jam. Gunakan Keluar setelah selesai. Akses Discord hanya meminta identify. Tidak ada pemberian role, DM otomatis atau pemeriksaan keanggotaan guild.
