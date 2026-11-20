# Drack Omni — ERP Omnichannel Shopee, TikTok Shop & Tokopedia

MVP sistem ERP omnichannel untuk seller marketplace Indonesia: semua pesanan, stok, produk, dan laporan dari Shopee, TikTok Shop, dan Tokopedia dikelola di satu dashboard.

Dibangun dengan Next.js 16 (App Router, Server Actions), React 19, dan Tailwind CSS 4.

## Fitur

| Modul | Isi |
| --- | --- |
| **Dashboard** | Omzet hari ini / 30 hari, laba kotor, AOV, grafik omzet harian per channel, produk terlaris, peringatan stok menipis, jumlah pesanan yang perlu tindakan |
| **Pesanan terpusat** | Satu daftar untuk semua toko, tab per status, filter toko & pencarian, aksi massal (atur pengiriman, serahkan ke kurir, selesai, batal), pilih gudang per pesanan, cetak label pengiriman & picking list |
| **Produk (Master SKU)** | Master produk dengan HPP, harga, margin; satu SKU bisa dipetakan ke banyak listing di banyak toko |
| **Listing Marketplace** | Mapping listing ke master SKU, deteksi listing belum di-mapping / stok belum sinkron, aktif/nonaktif, salin listing ke toko lain |
| **Stok & Gudang** | Multi-gudang, stok fisik / dipesan / tersedia, barang masuk/keluar, stock opname, transfer antar gudang, log mutasi |
| **Sinkronisasi stok** | Otomatis setiap ada pesanan, pengiriman, pembatalan, atau penyesuaian stok: stok tersedia × % buffer dikirim ke semua listing yang terhubung |
| **Laporan** | Omzet, biaya platform, HPP, laba kotor per toko & per produk dengan rentang tanggal, export CSV |
| **Toko terhubung** | Kelola toko, auto-sync on/off per toko, log sinkronisasi, OAuth seller (mode live) |
| **Keuangan** | Rekonsiliasi pencairan per pesanan (rincian potongan, menunggu/cair/selisih, catat nominal cair, tandai selisih selesai), pengeluaran operasional per bulan, laba rugi per toko & per bulan; export CSV |
| **Kasir (POS)** | Jual di toko fisik: cari/scan SKU atau barcode, keranjang, diskon, tunai/QRIS/transfer/kartu, kembalian, pilih outlet; stok langsung terpotong, struk 58/80 mm |
| **Pengguna & peran** | Owner, Admin, Gudang, CS. Izin dicek di server untuk setiap halaman dan aksi (`lib/auth/roles.ts`); menu yang tidak boleh dibuka disembunyikan |

### Alur stok

```
Pesanan dibayar        → stok "dipesan" (reserved) naik
Diserahkan ke kurir    → stok fisik turun, reserved dilepas
Dibatalkan (sebelum kirim) → reserved dilepas
Tersedia = fisik − dipesan (semua gudang)
Stok di marketplace = tersedia × stockPushPercent%
```

## Menjalankan

Web app ada di folder `web/` (root repo berisi aplikasi Android).

```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

Data disimpan di `data/db.json` (otomatis dibuat dengan data contoh pada pertama kali dijalankan; bisa direset dari halaman **Pengaturan**).

## Login

Semua halaman aplikasi (`/dashboard`, `/orders`, dst.) butuh login. Pilihan akun:

- **Daftar sendiri:** `/daftar` (email → kode 6 digit → nama bisnis dan password). Setiap pendaftar menjadi Owner bisnis (tenant) baru dengan data kosong dan terpisah dari bisnis lain. Di lokal tanpa `RESEND_API_KEY` kode muncul di log server.
- **Development:** akun demo `demo@drack.site` / `demo12345`, dengan data contoh di tenant demo tersendiri (otomatis nonaktif setelah tenant #1 punya akun Owner asli; akun staf dan bisnis yang mendaftar sendiri tidak mematikannya).
- **VPS:** `npm run user:add -- email@kamu.com passwordkamu "Nama"` (disimpan di `data/users.json`, hash scrypt; akun ini milik tenant #1).
- **Cloudflare / Cloud Run / Google AI Studio:** set `ADMIN_EMAIL` dan `ADMIN_PASSWORD` (di Cloudflare sebagai secret, lihat [docs/deploy-cloudflare.md](docs/deploy-cloudflare.md)).

Akun demo, akun `ADMIN_EMAIL`, akun dari `npm run user:add` dan pendaftar baru berperan **Owner** bisnisnya. Owner membuat akun staf (Admin, Gudang, CS), mengubah peran dan menonaktifkan akun di halaman **Pengguna**; perubahan berlaku di permintaan berikutnya tanpa login ulang.

Production wajib `AUTH_SECRET` (min. 32 karakter). Daftar lengkap env var ada di [`.env.example`](.env.example).

## Deploy ke Cloudflare Workers (drack.online)

Produksi berjalan di **Cloudflare Workers** (adapter `@opennextjs/cloudflare`) dengan data di **Cloudflare D1**. Cloudflare Workers Builds mem-build dan men-deploy setiap push ke `main`. Langkah lengkap, password admin, domain, backup dan batasan: [docs/deploy-cloudflare.md](docs/deploy-cloudflare.md).

```
npm run cf:build     # build Worker ke .open-next/
npm run cf:preview   # jalankan di runtime Workers lokal + D1 lokal
npm run cf:deploy    # build + deploy (butuh wrangler login)
npm run cf:migrate   # terapkan migrations/ ke D1 remote
```

Tanpa binding D1 (dev, test, cPanel) aplikasi tetap memakai file `data/*.json`.

## Deploy ke cPanel (alternatif)

Paket server mandiri untuk **Setup Node.js App** di cPanel: `npm run build:cpanel` → `dist/cpanel` (startup file `server.js`). Workflow GitHub Actions-nya sekarang hanya dijalankan manual. Langkah lengkap: [docs/deploy-cpanel.md](docs/deploy-cpanel.md).

## Google AI Studio

Repo ini bisa di-import ke Google AI Studio (mode Build → Import from GitHub). Lihat [docs/google-ai-studio.md](docs/google-ai-studio.md).

## Mode demo vs live

Secara bawaan aplikasi berjalan di **mode demo**: marketplace disimulasikan (tombol "Tarik pesanan" membuat pesanan contoh baru), jadi semua fitur bisa dicoba tanpa akun partner.

Untuk menghubungkan toko asli, daftar sebagai developer/partner lalu set environment variable:

```bash
MARKETPLACE_MODE=live
APP_URL=https://erp.domainanda.com      # dipakai untuk redirect OAuth

# Shopee Open Platform (https://open.shopee.com)
SHOPEE_PARTNER_ID=...
SHOPEE_PARTNER_KEY=...
# SHOPEE_HOST=https://partner.test-stable.shopeemobile.com   # sandbox

# TikTok Shop Partner Center (https://partner.tiktokshop.com) — juga dipakai untuk toko Tokopedia
TIKTOK_APP_KEY=...
TIKTOK_APP_SECRET=...
TIKTOK_SERVICE_ID=...

# Sinkron berkala
CRON_SECRET=...
```

Lalu buka **Toko Terhubung → Hubungkan Shopee / TikTok Shop / Tokopedia**. Untuk sinkron otomatis, panggil endpoint berikut tiap beberapa menit (Vercel Cron, GitHub Actions, crontab):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://erp.domainanda.com/api/cron/sync
```

Adapter API ada di `lib/marketplaces/`:

- `shopee.ts`: Shopee Open Platform v2 (signature HMAC-SHA256, `get_order_list`/`get_order_detail`, `update_stock`, `ship_order`, `get_tracking_number`)
- `tiktok.ts`: TikTok Shop API versi 202309 (signature HMAC-SHA256, `orders/search`, `inventory/update`, `packages/{id}/ship`)

> ⚠️ Adapter mode live belum diuji ke API asli karena butuh kredensial partner. Cek ulang field & endpoint terhadap dokumentasi terbaru saat pertama kali menghubungkan toko.

## Struktur

```
app/                 halaman (dashboard, orders, products, listings, inventory, reports, stores, settings)
app/actions.ts       server actions (semua mutasi)
app/api/             OAuth callback & cron sync
lib/erp.ts           logika bisnis: stok, reservasi, sinkron, pesanan
lib/db.ts            penyimpanan JSON (file, atau snapshot D1 di Cloudflare)
lib/store/           backend Cloudflare D1: snapshot per request, mutate() + optimistic concurrency
migrations/          skema D1
lib/seed.ts          data contoh
lib/marketplaces/    adapter Shopee & TikTok Shop/Tokopedia
components/          komponen UI
```

## Sebelum dipakai produksi

- Login saat ini satu peran (semua user bisa semua aksi). Tambahkan peran/izin per user dan multi-tenant sebelum dipakai banyak seller.
- Pecah dokumen JSON menjadi tabel per entitas (D1/PostgreSQL). Di Cloudflare seluruh data masih satu dokumen gzip per baris D1 (batas ~2 MB, lihat docs/deploy-cloudflare.md); di cPanel file JSON hanya aman untuk satu server.
- Simpan token OAuth toko secara terenkripsi dan tambahkan refresh token otomatis.
- Pakai webhook/push notification marketplace selain polling cron.
- Salin listing ke marketplace asli belum didukung (butuh mapping kategori & atribut per marketplace).
