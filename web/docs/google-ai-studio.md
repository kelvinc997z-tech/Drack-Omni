# Membuka Drack Omni di Google AI Studio

Google AI Studio (mode **Build**) bisa meng-import repo GitHub berbasis Next.js, menjalankannya, lalu sync dua arah: perubahan dari AI Studio di-push ke GitHub, dan perubahan dari GitHub bisa di-pull ke AI Studio.

## 1. Lokasi kode

Semua kode ada di repo `kelvinc997z-tech/Drack-Omni`, branch `main`. Root repo berisi aplikasi Android (di-sync dengan AI Studio mode Android), sedangkan web app Next.js ini ada di folder `web/`. Untuk AI Studio mode **web**, arahkan import/root project ke folder `web/` kalau AI Studio menyediakan pilihan itu.

## 2. Import

1. Buka https://aistudio.google.com → **Build**.
2. Di kotak prompt, klik **+** (Add files) → **Import from GitHub**.
3. Hubungkan akun GitHub kalau diminta, lalu pilih repo `kelvinc997z-tech/Drack-Omni` (atau tempel URL-nya), branch `main`.
4. Tunggu AI Studio mendeteksi framework (Next.js) dan mem-build aplikasinya.

## 3. Isi environment variable

AI Studio akan meminta env var yang dipakai kode. Lihat daftar lengkap di [`.env.example`](../.env.example). Minimal:

| Variabel | Isi |
| --- | --- |
| `AUTH_SECRET` | String acak minimal 32 karakter (wajib di production) |
| `ADMIN_EMAIL` | Email untuk login ke dashboard |
| `ADMIN_PASSWORD` | Password login, minimal 10 karakter |
| `APP_URL` | URL publik aplikasi (mis. `https://seller.drack.site`) |

Untuk sekadar mencoba, `ALLOW_DEMO_LOGIN=1` mengaktifkan akun demo `demo@drack.site` / `demo12345`, tapi hanya selama `ADMIN_EMAIL` belum diisi. Jangan dipakai untuk data asli.

## 4. Sync

Di **Settings → GitHub** di AI Studio:

- **Push**: kirim perubahan yang dibuat Gemini ke GitHub.
- **Pull**: ambil perubahan terbaru dari GitHub (misalnya hasil kerja Claude Code) ke AI Studio.

Saat import pertama, AI Studio bisa mengubah beberapa file supaya build-nya jalan, lalu meminta force-push. Sebaiknya push ke **branch baru**, jangan menimpa `main`, supaya perubahannya bisa dicek dulu.

## Batasan yang perlu diketahui

- **Data tidak permanen.** AI Studio men-deploy ke Cloud Run, yang tidak punya disk permanen. File `data/db.json` (pesanan, stok, produk) akan kembali ke data contoh setiap kali container restart. Untuk data asli, pakai VPS (lihat README) atau migrasikan ke PostgreSQL (roadmap di [`architecture.md`](architecture.md)).
- **Akun login** lewat `ADMIN_EMAIL` dan `ADMIN_PASSWORD` hanya satu akun. `npm run user:add` butuh terminal dan disk permanen, jadi hanya cocok untuk VPS.
- **Sinkron berkala** (`/api/cron/sync`) harus dipanggil dari scheduler luar, misalnya Cloud Scheduler, dengan header `Authorization: Bearer <CRON_SECRET>`.
- Langkah di atas disusun dari pengumuman fitur GitHub import di AI Studio. Nama menu bisa sedikit berbeda; ikuti tampilan AI Studio kalau berbeda.
