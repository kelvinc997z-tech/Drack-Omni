# Deploy Drack Omni ke Cloudflare Workers + D1

Website (`web/`) berjalan di **Cloudflare Workers** lewat adapter [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare), dengan data toko dan akun disimpan di **Cloudflare D1**. Panduan cPanel lama tetap ada di [deploy-cpanel.md](deploy-cpanel.md).

| Komponen | Nilai |
| --- | --- |
| Worker | `drack-omni` (`wrangler.jsonc`) |
| URL bawaan | `https://drack-omni.kelvinc997z.workers.dev` |
| Domain | `drack.online`, `www.drack.online` (lihat bagian [Domain](#domain)) |
| Database | D1 `drack-omni` (id `cf97ca37-31cc-4dad-8833-13fd5c341be5`), binding `DB` |
| Skema | `migrations/0001_documents.sql`, `migrations/0002_tenancy_auth_codes.sql` |
| Var biasa | `APP_URL=https://drack.online`, `NODE_ENV=production`, `MARKETPLACE_MODE=demo` (di `wrangler.jsonc`) |
| Secret | `AUTH_SECRET`, `ADMIN_EMAIL` (sudah di-set), `ADMIN_PASSWORD` (diisi pemilik, lihat langkah 1) |
| Secret pendaftaran | `RESEND_API_KEY`, `MAIL_FROM` (lihat [Pendaftaran mandiri dan email](#pendaftaran-mandiri-dan-email)) |
| Secret mode live | `TOKEN_ENC_KEY`, `CRON_SECRET`, `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY`, `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_SERVICE_ID` (lihat [Integrasi marketplace (mode live)](#integrasi-marketplace-mode-live)) |
| Secret AI (opsional) | `GEMINI_API_KEY`; var opsional `GEMINI_MODEL_FAST`, `GEMINI_MODEL_BALANCED`, `AI_CALLS_PER_HOUR` (lihat [Fitur AI (Gemini)](#fitur-ai-gemini)) |
| Cron Trigger | `*/5 * * * *` → `scheduled()` di `custom-worker.ts`, hanya bekerja bila `MARKETPLACE_MODE=live` |

Status 18 November 2026: Worker `drack-omni` sudah dibuat, secret `AUTH_SECRET` dan `ADMIN_EMAIL` sudah di-set, dan migrasi D1 sudah diterapkan ke database remote. Kode aplikasi belum ter-upload: deploy pertama dilakukan lewat Workers Builds (langkah 2) atau `npm run cf:deploy` dari komputer sendiri. Sampai itu terjadi, URL workers.dev hanya berisi Worker kosong.

## Cara kerjanya

- `npm run cf:build` menjalankan `next build` lalu mengubah hasilnya menjadi Worker di `.open-next/` (`worker.js` + file statis untuk binding `ASSETS`).
- Worker tidak punya disk, jadi penyimpanan file JSON diganti D1. Data ERP setiap bisnis (tenant) disimpan sebagai **satu dokumen JSON terkompresi gzip** di tabel `documents`: baris `db` untuk tenant #1 (bisnis yang sudah ada sebelum multi-tenant), `db:<tenantId>` untuk bisnis yang mendaftar sendiri, `db:demo` untuk akun demo. Semua akun pengguna ada di baris `users`, daftar bisnis di baris `tenants`. Kode verifikasi email ada di tabel `auth_codes` dan `auth_rate_events`. Detail: [architecture.md](architecture.md) bagian 1.7.
- Setiap request memuat dokumen itu sekali dari D1 (`lib/store/snapshot.ts`), lalu semua logika bisnis membaca/menulis salinan di memori secara sinkron seperti sebelumnya (`readDB()`/`writeDB()`).
- Setiap aksi (server action, callback OAuth) berjalan di dalam `mutate()`: data dimuat ulang segar, aksi dijalankan, dan perubahan disimpan di akhir dengan **optimistic concurrency**. Pengecualian di mode live: tarik pesanan, atur pengiriman, sinkron stok, impor listing dan cron memanggil API marketplace dulu di luar `mutate()`, lalu menyimpan hasilnya dalam `mutate()` pendek, supaya bentrok versi tidak mengulang panggilan API. Kolom `version` harus naik tepat satu; kalau request lain sudah menyimpan duluan, trigger SQL membatalkan penyimpanan, aksi diulang sekali dengan data terbaru, dan kalau masih bentrok pengguna melihat pesan "Data baru saja diubah oleh pengguna lain".
- Di luar Cloudflare (`npm run dev`, test, cPanel) tidak ada binding `DB`, jadi aplikasi tetap memakai file `data/db.json` dan `data/users.json` seperti dulu.
- Database D1 yang masih kosong otomatis diisi data demo untuk tenant #1 pada request pertama. Bisnis yang mendaftar lewat `/daftar` mulai dengan data kosong.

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

## Integrasi marketplace (mode live)

Produksi saat ini `MARKETPLACE_MODE=demo`: toko, pesanan dan stok disimulasikan, dan Cron Trigger tidak melakukan apa-apa. Langkah ke uji sandbox lalu live:

### 1. Daftar aplikasi dan redirect URL

| Marketplace | Tempat | Isi |
| --- | --- | --- |
| Shopee | [Shopee Open Platform](https://open.shopee.com) → App → **Test (sandbox)** dulu, lalu Live | Redirect URL domain: `https://drack.online`. Callback yang dipakai aplikasi: `https://drack.online/api/auth/shopee/callback` |
| TikTok Shop | [TikTok Shop Partner Center](https://partner.tiktokshop.com) → App → **Redirect URL** | `https://drack.online/api/auth/tiktok/callback` |
| Tokopedia | Lewat app TikTok Shop yang sama (Tokopedia sudah memakai API TikTok Shop) | Tidak perlu redirect URL sendiri: tombol "Hubungkan Tokopedia" memakai alur dan callback TikTok (`/api/auth/tiktok/callback`). Channel tiap toko (TikTok Shop atau Tokopedia) ditentukan dari data toko hasil otorisasi; data toko TikTok tidak selalu menandai Tokopedia, jadi toko yang tidak bertanda masuk sebagai TikTok Shop dan bisa diganti lewat **Ganti channel** di kartu toko (Owner/Admin). |

Sebelum domain dipindah ke Worker (lihat [Domain](#domain)), ganti `drack.online` dengan URL workers.dev dan sesuaikan var `APP_URL`. Halaman yang biasanya diminta saat review partner: `https://drack.online/kebijakan-privasi` dan `https://drack.online/syarat-layanan`.

Izin API yang dibutuhkan: Shopee (Product, Order, Logistics, Shop); TikTok Shop (Authorization, Product, Order, Fulfillment).

### 2. Secret

> **Selalu pilih type _Secret_, bukan _Text_.** Variabel type Text yang ditambahkan di dashboard dihapus setiap kali deploy (var biasa diambil ulang dari `wrangler.jsonc`), jadi kunci marketplace yang disimpan sebagai Text hilang setelah push berikutnya dan aplikasi menganggapnya "belum diatur". Secret tetap ada di antara deploy. Kalau terlanjur Text: hapus variabelnya, lalu **Add** lagi dengan type **Secret**.

Di **Workers & Pages** → **drack-omni** → **Settings** → **Variables and Secrets** → **Add** (Type: **Secret**), atau `npx wrangler secret put NAMA`:

| Secret | Isi |
| --- | --- |
| `TOKEN_ENC_KEY` | Kunci enkripsi token toko. Buat sekali: `openssl rand -base64 32`. **Jangan diganti** setelah toko terhubung: token lama tidak bisa dibuka lagi dan semua toko harus disambungkan ulang. Tanpa secret ini production menolak menyimpan token. |
| `CRON_SECRET` | String acak (`openssl rand -hex 32`); dipakai Cron Trigger untuk memanggil `/api/cron/sync`. |
| `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` | Partner ID dan Key dari app Shopee (sandbox dan live punya pasangan berbeda). |
| `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_SERVICE_ID` | Dari app TikTok Shop Partner Center. |

Var biasa (di `wrangler.jsonc`, bagian `vars`):

| Var | Sandbox | Live |
| --- | --- | --- |
| `SHOPEE_HOST` | `https://partner.test-stable.shopeemobile.com` | tidak perlu (bawaan `https://partner.shopeemobile.com`) |
| `TIKTOK_HOST` | biarkan bawaan (`https://open-api.tiktokglobalshop.com`) kecuali Partner Center menyebut host lain untuk toko uji | tidak perlu |
| `MARKETPLACE_MODE` | `live` | `live` |

### 3. Pindah ke `MARKETPLACE_MODE=live` (dan kembali)

`MARKETPLACE_MODE` adalah var biasa di `web/wrangler.jsonc`. Setiap deploy menimpa var di dashboard dengan isi file ini, jadi **ubah mode lewat file, bukan lewat dashboard** (var Text yang diubah di dashboard kembali ke isi `wrangler.jsonc` pada push berikutnya).

**Ke live:**

1. Pastikan secret sudah terpasang (type **Secret**). Cek di **Toko Terhubung** → **Cek koneksi API** (Owner/Admin, juga tampil di mode demo): nama secret per channel dengan status terpasang/belum, tanpa nilai. Tombol **Uji kunci TikTok** menukar kode otorisasi palsu ke TikTok: "diterima" berarti app key dan secret benar (kodenya saja yang ditolak), "ditolak" berarti app key/secret salah. Tidak ada yang berubah di TikTok maupun di data.
2. Di `web/wrangler.jsonc`, bagian `vars`, ubah baris
   `"MARKETPLACE_MODE": "demo"` menjadi `"MARKETPLACE_MODE": "live"`
   (untuk sandbox Shopee tambahkan juga `"SHOPEE_HOST": "https://partner.test-stable.shopeemobile.com"`).
3. Commit dan push ke `main`. Workers Builds men-deploy otomatis (atau `npm run cf:deploy` / workflow GitHub Actions). Setelah deploy, **Toko Terhubung** menampilkan tombol **Hubungkan ...** dan kartu **Hapus data demo & mulai data asli**.
4. Data di D1 masih berisi toko, listing dan pesanan demo. Data demo itu tidak pernah disinkron ke marketplace (toko tanpa token OAuth dilewati) dan pesanannya tidak bisa diatur pengirimannya. Owner membersihkannya di **Toko Terhubung** → **Hapus data demo & mulai data asli** → ketik `HAPUS DEMO` → konfirmasi. Yang dihapus: toko demo beserta listing dan pesanannya, produk dan stok contoh, riwayat stok, contoh retur, wave, tag, pemasok, PO, stock opname, payout dan biaya. Yang tetap: pengguna, pengaturan, gudang, toko yang dihubungkan lewat OAuth, dan data yang dibuat sendiri. Tidak ada yang dihapus otomatis.
5. **Hubungkan TikTok Shop / Tokopedia** (dan Shopee bila kuncinya sudah ada) → login seller → kembali ke `/stores`. Setiap toko yang diotorisasi (termasuk semua toko akun utama Shopee) menjadi satu toko, dan listingnya langsung diimpor. Periksa channel toko TikTok/Tokopedia; kalau keliru, pakai **Ganti channel** di kartu toko.
6. **Listing**: periksa mapping. Varian yang seller SKU-nya sama dengan master SKU sudah ter-mapping otomatis dan langsung menerima stok dari ERP, jadi pastikan stok master benar sebelum menghubungkan toko asli. Sisanya di-mapping manual; **Impor listing** bisa diulang kapan saja.
7. Pesanan ditarik otomatis tiap 5 menit (atau tombol **Tarik pesanan**; tanpa toko live yang siap, tombol itu menjawab "Belum ada toko live yang siap disinkron").

Tanpa kunci Shopee (pendaftaran belum selesai): tombol "Hubungkan Shopee" nonaktif dengan keterangan "Kunci Shopee belum diatur", dan sinkron melewati channel itu tanpa log error. Begitu `SHOPEE_PARTNER_ID` dan `SHOPEE_PARTNER_KEY` ditambahkan sebagai Secret, tombolnya aktif tanpa perlu push kode.

**Kembali ke demo:** ubah lagi baris itu menjadi `"MARKETPLACE_MODE": "demo"`, commit, push. Cron berhenti menyinkron, OAuth ditutup, dan token toko live tetap tersimpan terenkripsi sampai toko diputus. Data demo yang sudah dihapus tidak kembali sendiri; tombol **Reset data demo** di Pengaturan (hanya ada di mode demo) mengisi ulang data demo dan **menimpa semua data**, termasuk toko live.

### Token dan "Sambungkan ulang"

Token di-refresh otomatis sebelum habis (Shopee kurang dari 30 menit, TikTok kurang dari 1 hari) di awal setiap sinkron dan sebelum setiap panggilan, lalu langsung disimpan. Kalau marketplace menolak refresh (izin dicabut, refresh token kedaluwarsa), toko berstatus **Token kedaluwarsa**, sinkron toko itu berhenti, dan kartunya menampilkan tombol **Sambungkan ulang**. Menyambungkan ulang memperbarui toko yang sama (listing, pesanan dan pengaturan tetap).

### Sinkron terjadwal

`wrangler.jsonc` punya `"triggers": { "crons": ["*/5 * * * *"] }` dan `"main": "custom-worker.ts"`. `custom-worker.ts` memakai fetch handler OpenNext (`.open-next/worker.js`, dibuat `npm run cf:build`) dan menambah `scheduled()`, yang memanggil `/api/cron/sync` lewat handler itu dengan `CRON_SECRET`. Di mode demo atau tanpa `CRON_SECRET` handler ini tidak melakukan apa-apa (pesanan demo tidak pernah dibuat oleh jadwal). Log ada di `npx wrangler tail` (`[scheduled] sinkron selesai: ...`). Uji lokal: `npx wrangler dev --test-scheduled --var MARKETPLACE_MODE:live --var CRON_SECRET:tes` lalu buka `http://localhost:8787/__scheduled`.

## Pendaftaran mandiri dan email

Seller mendaftar sendiri di `/daftar` (email → kode 6 digit → nama, nama bisnis, password) dan langsung menjadi Owner bisnis baru dengan data kosong. Login punya tautan **Lupa password** (`/lupa-password`) dengan kode yang sama. Detail keamanan: [architecture.md](architecture.md) bagian 1.7.

### Langkah produksi (sekali)

1. **Migrasi D1** (menambah tabel `auth_codes` dan `auth_rate_events`; data tidak disentuh). Deploy command Workers Builds sudah menjalankannya; manual:
   ```bash
   cd web
   npm run cf:migrate   # = npx wrangler d1 migrations apply drack-omni --remote
   ```
   Jalankan **sebelum** atau bersama deploy kode ini. Tanpa tabel itu, `/daftar` dan Lupa password gagal (login, dashboard dan sinkron tetap jalan).
2. **Resend**: buat akun di [resend.com](https://resend.com), **Domains** → **Add domain** → `drack.online`, lalu tambahkan record DNS (SPF/DKIM, dan MX `send` bila diminta) yang ditampilkan Resend di tab DNS Cloudflare sampai statusnya **Verified**. Record MX/TXT email Hostinger yang sudah ada jangan dihapus. **API Keys** → **Create API key** (izin *Sending access*, domain `drack.online`).
3. **Secret** (type **Secret**, lihat catatan di [Secret](#2-secret)), di dashboard atau:
   ```bash
   npx wrangler secret put RESEND_API_KEY      # re_...
   # MAIL_FROM is a plain var in wrangler.jsonc ("Drack Omni <noreply@drack.online>"), not a secret
   ```
   Alamat `MAIL_FROM` harus memakai domain yang sudah diverifikasi di Resend.
4. Deploy, lalu uji: daftar dengan email sendiri di `/daftar`. Kode masuk dengan subjek "123456 adalah kode verifikasi Drack Omni Anda". Kalau email tidak datang, `npx wrangler tail` menampilkan `[mail] Resend menolak email: ...` (misalnya domain belum terverifikasi).

Tanpa `RESEND_API_KEY` production menolak mengirim kode dengan pesan "Pengiriman email belum dikonfigurasi". Di lokal (`npm run dev`) tanpa kunci, isi email termasuk kodenya ditulis ke log server.

### Tenant #1 (data yang sudah ada)

Tidak ada langkah manual. Pada request pertama setelah deploy, aplikasi membuat baris `tenants` dari baris `db` yang sudah ada: data itu menjadi **tenant #1** (nama dari nama bisnis di pengaturan, atau "Drack Omni"), semua akun yang sudah ada menjadi milik tenant #1, dan `ADMIN_EMAIL` tetap Owner-nya. Baris `db` dan `users` tidak ditulis ulang atau dipindah, jadi tidak ada data yang hilang; cookie login lama tetap berlaku. Nama bisnis bisa diganti Owner di **Pengaturan** → **Profil bisnis**.

Untuk memastikan: `npx wrangler d1 execute drack-omni --remote --command "SELECT key, version FROM documents"` menampilkan `db`, `users` dan (setelah request pertama) `tenants`, plus `db:<id>` untuk setiap bisnis yang mendaftar.

### Batas

- Cron melayani maksimal `SYNC_TENANTS_PER_RUN` bisnis (bawaan 5, var biasa) yang punya toko live per putaran 5 menit, bergiliran. Dengan 20 bisnis live, tiap bisnis disinkron sekitar tiap 20 menit; naikkan var itu bila paket Workers dan batas subrequest mengizinkan (Paid: 1.000 subrequest per invocation).
- Satu toko marketplace belum dicegah terhubung ke dua bisnis sekaligus. Kalau terjadi, rotasi refresh token Shopee membuat salah satunya berstatus "Token kedaluwarsa".
- Reset password tidak mengeluarkan sesi lain yang masih aktif (cookie berlaku 7 hari).

## Fitur AI (Gemini)

Menu **AI** (Agent pesanan, Mapping SKU, Ramalan stok, Insight, SEO listing) dan tile **Insight AI** di Dashboard memanggil Gemini API dari server. Tanpa kunci semuanya tetap tampil dengan keterangan "AI belum diaktifkan (GEMINI_API_KEY)" dan tidak ada yang rusak; angka ramalan stok tetap dihitung tanpa AI.

1. Buat API key di **Google AI Studio** (aistudio.google.com → **Get API key**). Pakai project Google Cloud milik bisnis dan aktifkan billing bila perlu kuota lebih dari free tier.
2. Di **Workers & Pages** → **drack-omni** → **Settings** → **Variables and Secrets** → **Add**: Type **Secret** (bukan Text, lihat catatan di [Secret](#2-secret)), Variable name `GEMINI_API_KEY`, Value: kunci tadi. Atau dari komputer sendiri:
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   ```
3. Tidak perlu deploy ulang: kunci dibaca per request. Buka menu **AI** sebagai Owner atau Admin.

| Nama | Type | Isi |
| --- | --- | --- |
| `GEMINI_API_KEY` | **Secret** | Wajib untuk AI. Dikirim hanya sebagai header `x-goog-api-key` ke `generativelanguage.googleapis.com`, tidak pernah ke browser atau log. |
| `GEMINI_MODEL_FAST` | var (opsional) | Model untuk semua fitur. Bawaan `gemini-3.5-flash-lite` (sama dengan aplikasi Android). |
| `GEMINI_MODEL_BALANCED` | var (opsional) | Model "balanced" cadangan. Bawaan `gemini-3.8-flash`. |
| `AI_CALLS_PER_HOUR` | var (opsional) | Batas panggilan AI per bisnis per jam. Bawaan 30. |

Var opsional sebaiknya ditaruh di `vars` di `wrangler.jsonc` (var type Text di dashboard hilang setiap deploy). Nama model yang bukan ID model yang valid diabaikan dan kembali ke bawaan.

Kontrol biaya: hanya peran Owner/Admin (izin `ai.use`) yang bisa memanggil AI, maksimal 30 panggilan per bisnis per jam (dihitung di tabel D1 `auth_rate_events`, bucket `ai:<tenantId>`, tanpa migrasi baru), satu panggilan per tombol, insight di-cache per hari. Jumlah panggilan dan token per hari per fitur tersimpan di dokumen bisnis (`ai.usage`) dan setiap panggilan menulis satu baris log `[ai] tenant=… feature=… model=… ok=… in=… out=… ms=…` (tanpa isi prompt) yang terlihat di Workers Logs.

`AI_MOCK=1` (jawaban contoh tanpa Gemini) hanya untuk `npm run dev`; di build production variabel itu tidak berpengaruh.

## Domain

Zona `drack.online` sudah aktif di Cloudflare, tetapi `drack.online` dan `www.drack.online` masih punya record A/AAAA/CNAME ke hosting lama (Hostinger). Custom Domain Worker tidak bisa dipasang selama record itu ada, dan menghapusnya memindahkan website dari hosting lama ke Worker. Data di D1 dimulai dari data demo, bukan salinan `data/db.json` cPanel.

Kalau sudah siap pindah:

1. **DNS** → **Records**: hapus record `A` dan `AAAA` untuk `drack.online` serta `CNAME` `www`. **Jangan** hapus record `MX`, `TXT` dan `CNAME` email Hostinger (`autoconfig`, `autodiscover`, `*._domainkey`), supaya email tetap jalan.
2. Pasang domain, pilih salah satu:
   - Dashboard: **Workers & Pages** → **drack-omni** → **Settings** → **Domains & Routes** → **Add** → **Custom domain** → `drack.online`, ulangi untuk `www.drack.online`.
   - Atau di `web/wrangler.jsonc` hapus komentar di blok `"routes"` (dua custom domain) lalu push/deploy.
3. Tunggu sertifikat aktif (beberapa menit), lalu buka `https://drack.online/login`.

Kalau ingin memindahkan data dari cPanel: download `data/db.json` dan `data/users.json` dari cPanel. Belum ada skrip impor; data perlu dikompresi gzip lalu ditulis ke baris `db`/`users` dengan `version` dinaikkan (bisnis lain ada di `data/tenants/<id>.json` → baris `db:<id>`, registry di `data/tenants.json` → baris `tenants`).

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
- **Cron sinkron marketplace** berjalan lewat Cron Trigger Worker tiap 5 menit (lihat [Sinkron terjadwal](#sinkron-terjadwal)). Belum ada lock: kalau satu putaran lebih lama dari 5 menit, putaran berikutnya bisa tumpang tindih (data tetap aman karena optimistic concurrency, tetapi API dipanggil dua kali).

## Perintah manual

Semua dari folder `web/`, setelah `npx wrangler login` (atau `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`):

```bash
npm run cf:migrate          # terapkan migrations/ ke D1 remote
npm run cf:deploy           # build + deploy Worker
npm run cf:preview          # build + jalankan di runtime Workers lokal (http://localhost:8787, D1 lokal)
npx wrangler tail           # log Worker produksi secara live
openssl rand -base64 48 | tr -d '\n' | npx wrangler secret put AUTH_SECRET   # ganti AUTH_SECRET
```

Untuk `cf:preview` buat file `web/.dev.vars` (sudah di-.gitignore) berisi `ADMIN_EMAIL`, `ADMIN_PASSWORD` dan `AUTH_SECRET` untuk tes (build Worker selalu `NODE_ENV=production`, jadi `/daftar` butuh `RESEND_API_KEY` dan `MAIL_FROM` juga), lalu jalankan sekali `npx wrangler d1 migrations apply drack-omni --local`. D1 lokal tersimpan di `web/.wrangler/` (juga di-.gitignore).

## Kembali ke cPanel

1. Jalankan workflow **Web – build & deploy to cPanel** secara manual di tab **Actions** (atau `npm run build:cpanel` lalu upload `dist/cpanel`, lihat [deploy-cpanel.md](deploy-cpanel.md)).
2. Kalau domain sudah dipindah ke Worker: hapus Custom Domain di **drack-omni → Settings → Domains & Routes**, lalu buat lagi record DNS `A`/`AAAA` `drack.online` dan `CNAME` `www` ke hosting cPanel.
3. Data D1 tidak ikut. Export dengan `wrangler d1 export` kalau perlu dipindahkan.

Kode yang sama jalan di kedua tempat: tanpa binding D1 aplikasi otomatis memakai file JSON.
