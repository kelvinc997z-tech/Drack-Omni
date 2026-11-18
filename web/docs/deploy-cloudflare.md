# Deploy Drack Omni ke Cloudflare Workers + D1

Website (`web/`) berjalan di **Cloudflare Workers** lewat adapter [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare), dengan data toko dan akun disimpan di **Cloudflare D1**. Panduan cPanel lama tetap ada di [deploy-cpanel.md](deploy-cpanel.md).

| Komponen | Nilai |
| --- | --- |
| Worker | `drack-omni` (`wrangler.jsonc`) |
| URL bawaan | `https://drack-omni.kelvinc997z.workers.dev` |
| Domain | `drack.online`, `www.drack.online` (lihat bagian [Domain](#domain)) |
| Database | D1 `drack-omni` (id `cf97ca37-31cc-4dad-8833-13fd5c341be5`), binding `DB` |
| Skema | `migrations/0001_documents.sql` |
| Var biasa | `APP_URL=https://drack.online`, `NODE_ENV=production`, `MARKETPLACE_MODE=demo` (di `wrangler.jsonc`) |
| Secret | `AUTH_SECRET`, `ADMIN_EMAIL` (sudah di-set), `ADMIN_PASSWORD` (diisi pemilik, lihat langkah 1) |

Status 18 November 2026: Worker `drack-omni` sudah dibuat, secret `AUTH_SECRET` dan `ADMIN_EMAIL` sudah di-set, dan migrasi D1 sudah diterapkan ke database remote. Kode aplikasi belum ter-upload: deploy pertama dilakukan lewat Workers Builds (langkah 2) atau `npm run cf:deploy` dari komputer sendiri. Sampai itu terjadi, URL workers.dev hanya berisi Worker kosong.

## Cara kerjanya

- `npm run cf:build` menjalankan `next build` lalu mengubah hasilnya menjadi Worker di `.open-next/` (`worker.js` + file statis untuk binding `ASSETS`).
- Worker tidak punya disk, jadi penyimpanan file JSON diganti D1. Seluruh data ERP disimpan sebagai **satu dokumen JSON terkompresi gzip** di tabel `documents` (baris `db`), akun pengguna di baris `users`.
- Setiap request memuat dokumen itu sekali dari D1 (`lib/store/snapshot.ts`), lalu semua logika bisnis membaca/menulis salinan di memori secara sinkron seperti sebelumnya (`readDB()`/`writeDB()`).
- Setiap aksi (server action, cron, callback OAuth) berjalan di dalam `mutate()`: data dimuat ulang segar, aksi dijalankan, dan perubahan disimpan di akhir dengan **optimistic concurrency**. Kolom `version` harus naik tepat satu; kalau request lain sudah menyimpan duluan, trigger SQL membatalkan penyimpanan, aksi diulang sekali dengan data terbaru, dan kalau masih bentrok pengguna melihat pesan "Data baru saja diubah oleh pengguna lain".
- Di luar Cloudflare (`npm run dev`, test, cPanel) tidak ada binding `DB`, jadi aplikasi tetap memakai file `data/db.json` dan `data/users.json` seperti dulu.
- Database D1 yang masih kosong otomatis diisi data demo pada request pertama.

## 1. Isi password admin (wajib, sekali saja)

Sampai langkah ini selesai, halaman `/login` menampilkan "Akun admin belum dikonfigurasi". Akun demo tidak aktif di production.

1. Buka [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **drack-omni**.
2. **Settings** → **Variables and Secrets** → **Add**.
3. Type: **Secret**, Variable name: `ADMIN_PASSWORD`, Value: password minimal 10 karakter (pakai password manager).
4. **Deploy**. Login di `/login` dengan `kelvinc997z@gmail.com` dan password tadi.

Setelah login sebagai Owner, buat akun staf di halaman **Pengguna**; akun itu tersimpan di D1.

Untuk mengganti email admin: ubah secret `ADMIN_EMAIL` dengan cara yang sama. `AUTH_SECRET` sudah dibuat acak (48 byte); kalau diganti, semua sesi login keluar.

## 2. Deploy otomatis dari GitHub (Workers Builds)

Hubungkan repo sekali di dashboard: **Workers & Pages** → **drack-omni** → **Settings** → **Build** → **Connect** → pilih GitHub `kelvinc997z-tech/Drack-Omni`, lalu isi:

| Kolom | Isi |
| --- | --- |
| Branch produksi | `main` |
| Root directory (Path) | `web` |
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx wrangler d1 migrations apply drack-omni --remote && npx opennextjs-cloudflare deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |
| Build variables | `NODE_VERSION` = `22`, `NEXT_TELEMETRY_DISABLED` = `1` |
| Build watch paths → Include | `web/*` (supaya perubahan aplikasi Android tidak memicu build website) |

> Jangan biarkan nilai bawaan Cloudflare (Build command kosong, Deploy command `npx wrangler deploy`, Root directory `/`): root repo berisi project Android, jadi build akan gagal dan Worker tidak pernah menerima kode website. Build pertama baru berjalan saat ada push setelah pengaturan disimpan.

Setelah itu setiap push ke `main` yang mengubah `web/` akan di-build dan di-deploy oleh Cloudflare. Kalau token build bawaan tidak punya izin D1 (deploy gagal di langkah migrasi), jalankan migrasi manual (lihat [Perintah manual](#perintah-manual)) dan pakai deploy command `npx opennextjs-cloudflare deploy` saja.

Secret yang di-set di dashboard tetap ada setelah setiap deploy. Var biasa diambil dari `wrangler.jsonc`, jadi ubah var di file itu, bukan di dashboard.

### Cadangan: deploy lewat GitHub Actions

Kalau Workers Builds bermasalah, workflow **"Web – deploy to Cloudflare Workers"** bisa men-deploy dari GitHub. Isi dua secret di GitHub (**Drack-Omni → Settings → Secrets and variables → Actions → New repository secret**):

| Secret | Isi |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token Cloudflare dengan izin Workers Scripts Edit + D1 Edit (template "Edit Cloudflare Workers" + D1 Edit) |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID (dashboard Cloudflare → Workers & Pages → kolom kanan "Account ID") |

Lalu **Actions → Web – deploy to Cloudflare Workers → Run workflow**. Setelah itu setiap push yang mengubah `web/` ikut ter-deploy. Pakai salah satu saja (Workers Builds *atau* GitHub Actions) supaya tidak deploy dua kali.

GitHub Actions `Web – build & deploy to cPanel` sekarang hanya jalan manual (tab **Actions** → **Run workflow**).

## Domain

Zona `drack.online` sudah aktif di Cloudflare, tetapi `drack.online` dan `www.drack.online` masih punya record A/AAAA/CNAME ke hosting lama (Hostinger). Custom Domain Worker tidak bisa dipasang selama record itu ada, dan menghapusnya memindahkan website dari hosting lama ke Worker. Data di D1 dimulai dari data demo, bukan salinan `data/db.json` cPanel.

Kalau sudah siap pindah:

1. **DNS** → **Records**: hapus record `A` dan `AAAA` untuk `drack.online` serta `CNAME` `www`. **Jangan** hapus record `MX`, `TXT` dan `CNAME` email Hostinger (`autoconfig`, `autodiscover`, `*._domainkey`), supaya email tetap jalan.
2. Pasang domain, pilih salah satu:
   - Dashboard: **Workers & Pages** → **drack-omni** → **Settings** → **Domains & Routes** → **Add** → **Custom domain** → `drack.online`, ulangi untuk `www.drack.online`.
   - Atau di `web/wrangler.jsonc` hapus komentar di blok `"routes"` (dua custom domain) lalu push/deploy.
3. Tunggu sertifikat aktif (beberapa menit), lalu buka `https://drack.online/login`.

Kalau ingin memindahkan data dari cPanel: download `data/db.json` dan `data/users.json` dari cPanel. Belum ada skrip impor; data perlu dikompresi gzip lalu ditulis ke baris `db`/`users` dengan `version` dinaikkan.

## Backup D1

```bash
cd web
# Backup seluruh database ke file SQL (berisi dokumen gzip sebagai BLOB)
npx wrangler d1 export drack-omni --remote --output backup-$(date +%F).sql
```

D1 juga punya **Time Travel**: pemulihan ke titik waktu mana pun dalam 30 hari terakhir (Workers Paid) atau 7 hari (Free):

```bash
npx wrangler d1 time-travel info drack-omni
npx wrangler d1 time-travel restore drack-omni --timestamp=2026-11-18T10:00:00Z
```

Simpan file backup di luar repo (file ini berisi token toko dan hash password).

## Batas yang perlu diketahui

- **Ukuran baris D1 ~2 MB.** Seluruh data ERP ada di satu baris. Data demo saat ini sekitar 32 KB setelah gzip, jadi masih jauh dari batas. Aplikasi menolak menyimpan kalau dokumen terkompresi melebihi ~1,9 MB (pesan jelas, data tidak rusak). Sebelum mendekati batas itu (ribuan pesanan per bulan), pindahkan ke tabel per entitas sesuai rencana di [architecture.md](architecture.md) bagian 2 dan 5: tabel `orders`, `order_items`, `stock`, `products` dst., dan query D1 langsung per halaman. Pola `loadSnapshot()`/`mutate()` bisa dipertahankan sebagai jalur transisi.
- **Satu penulis pada satu waktu.** Setiap aksi menulis ulang seluruh dokumen. Untuk satu toko dengan beberapa staf ini cukup; bentrok diulang otomatis sekali.
- **CPU per request.** Paket Workers **Free** membatasi ~10 ms CPU per request; halaman dashboard (render Next.js + gunzip + parse JSON) diukur di lokal sekitar 25–95 ms per request, dan login (scrypt) lebih berat lagi. Di paket Free request seperti itu bisa gagal dengan error 1102. Pakai **Workers Paid** (US$5/bulan, 30 detik CPU per request, termasuk 10 juta request): **Workers & Pages** → **Plans** → **Workers Paid**.
- **Ukuran Worker.** Hasil build sekitar 1,7 MB setelah gzip (batas Free 3 MB, Paid 10 MB).
- **Rate limit login** masih di memori per instance Worker, jadi tidak berlaku global. Untuk proteksi tambahan, aktifkan aturan Rate Limiting Cloudflare untuk `POST /login`.
- **Cron sinkron marketplace** (`/api/cron/sync`) belum dijadwalkan di Cloudflare. Untuk mode live: set secret `CRON_SECRET` dan panggil endpoint itu dari scheduler eksternal, atau tambahkan Cron Trigger.

## Perintah manual

Semua dari folder `web/`, setelah `npx wrangler login` (atau `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`):

```bash
npm run cf:migrate          # terapkan migrations/ ke D1 remote
npm run cf:deploy           # build + deploy Worker
npm run cf:preview          # build + jalankan di runtime Workers lokal (http://localhost:8787, D1 lokal)
npx wrangler tail           # log Worker produksi secara live
openssl rand -base64 48 | tr -d '\n' | npx wrangler secret put AUTH_SECRET   # ganti AUTH_SECRET
```

Untuk `cf:preview` buat file `web/.dev.vars` (sudah di-.gitignore) berisi `ADMIN_EMAIL`, `ADMIN_PASSWORD` dan `AUTH_SECRET` untuk tes, lalu jalankan sekali `npx wrangler d1 migrations apply drack-omni --local`. D1 lokal tersimpan di `web/.wrangler/` (juga di-.gitignore).

## Kembali ke cPanel

1. Jalankan workflow **Web – build & deploy to cPanel** secara manual di tab **Actions** (atau `npm run build:cpanel` lalu upload `dist/cpanel`, lihat [deploy-cpanel.md](deploy-cpanel.md)).
2. Kalau domain sudah dipindah ke Worker: hapus Custom Domain di **drack-omni → Settings → Domains & Routes**, lalu buat lagi record DNS `A`/`AAAA` `drack.online` dan `CNAME` `www` ke hosting cPanel.
3. Data D1 tidak ikut. Export dengan `wrangler d1 export` kalau perlu dipindahkan.

Kode yang sama jalan di kedua tempat: tanpa binding D1 aplikasi otomatis memakai file JSON.
