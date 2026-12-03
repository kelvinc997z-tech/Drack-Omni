# Arsitektur Drack Omni: dari MVP ke ERP Produksi

> Status: Draft untuk review. Ditulis berdasarkan kode di commit `c4cf2e1` (branch kerja saat ini).
> Semua rujukan `file:line` mengacu ke versi file di commit `c4cf2e1`. File `lib/erp.ts` dan `app/actions.ts` sedang diubah di working tree, jadi nomor baris bisa bergeser; cek dengan `git show c4cf2e1:<path>`.
> Klaim tentang API Shopee/TikTok Shop yang ditandai *(verifikasi)* belum dicek ke dokumentasi resmi terbaru dan wajib dicek sebelum implementasi.

Daftar isi:

1. [Sistem saat ini](#1-sistem-saat-ini)
2. [Domain model, bounded context, dan skema produksi](#2-domain-model-bounded-context-dan-skema-produksi)
3. [Arsitektur integrasi](#3-arsitektur-integrasi)
4. [Temuan pada kode saat ini](#4-temuan-pada-kode-saat-ini)
5. [Roadmap dan ADR](#5-roadmap-dan-adr)

---

## 1. Sistem saat ini

### 1.1 Ringkasan

Drack Omni adalah satu aplikasi Next.js 16 (App Router, Server Actions, React 19) yang berjalan sebagai satu proses Node. Semua state disimpan di satu file JSON (`data/db.json`) yang dimuat sekali ke memori (`lib/db.ts:13-23`) lalu ditulis ulang seluruhnya setiap mutasi (`lib/db.ts:26-31`). Tidak ada autentikasi (`app/actions.ts:8`).

| Aspek | Kondisi sekarang |
| --- | --- |
| Runtime | Satu proses `next start`/`next dev`. Tidak ada worker terpisah. |
| Penyimpanan | JSON file, cache in-process, tulis atomik via rename (tanpa `fsync`). |
| Mutasi | 13 Server Action di `app/actions.ts`, semua memanggil `lib/erp.ts`. |
| Integrasi | Adapter Shopee v2 dan TikTok Shop 202309 (`lib/marketplaces/`), aktif bila `MARKETPLACE_MODE=live`. Tokopedia memakai adapter TikTok (`lib/marketplaces/tiktok.ts:195-196`). |
| Ingest pesanan | Polling: tombol "Tarik pesanan" atau `GET /api/cron/sync` (`app/api/cron/sync/route.ts:9-15`). Tidak ada webhook. |
| Push stok | Sinkron, berurutan, di dalam request yang memicu perubahan (`lib/erp.ts:95-137`). Tanpa antrean/retry. |
| OAuth | `app/api/auth/[channel]/route.ts` dan `.../callback/route.ts`. Token disimpan plaintext di record `Store`. Tanpa refresh. |
| Laporan | Dihitung on-the-fly dari seluruh `db.orders` (`lib/analytics.ts`, `lib/reports.ts`). |

### 1.2 C4 Level 1: System Context

```mermaid
C4Context
    title Drack Omni - System Context (saat ini)
    Person(seller, "Seller / staf gudang", "Mengelola pesanan, stok, listing")
    System(omni, "Drack Omni", "Next.js 16 monolith + JSON file")
    System_Ext(shopee, "Shopee Open Platform v2", "Order, Product, Logistics API")
    System_Ext(tts, "TikTok Shop Partner API 202309", "TikTok Shop & Tokopedia")
    System_Ext(cron, "Scheduler eksternal", "Vercel Cron / crontab / GH Actions")

    Rel(seller, omni, "Pakai via browser", "HTTPS, tanpa login")
    Rel(omni, shopee, "Polling pesanan, update_stock, ship_order", "HTTPS + HMAC")
    Rel(omni, tts, "orders/search, inventory/update, ship", "HTTPS + HMAC")
    Rel(cron, omni, "GET /api/cron/sync", "Bearer CRON_SECRET")
    Rel(seller, shopee, "OAuth otorisasi toko", "redirect")
    Rel(seller, tts, "OAuth otorisasi toko", "redirect")
```

### 1.3 C4 Level 2: Container

```mermaid
C4Container
    title Drack Omni - Container (saat ini)
    Person(seller, "Seller")
    System_Ext(mp, "Marketplace APIs", "Shopee / TikTok Shop / Tokopedia")
    System_Ext(cron, "Scheduler")

    Container_Boundary(app, "Satu proses Node (next start)") {
        Container(ui, "App Router pages", "RSC, app/(app)/*", "Dashboard, Orders, Products, Listings, Inventory, Reports, Stores, Settings")
        Container(actions, "Server Actions", "app/actions.ts", "Semua mutasi, tanpa auth")
        Container(routes, "Route Handlers", "app/api/*, reports/export", "OAuth, cron sync, export CSV")
        Container(erp, "Domain + integrasi", "lib/erp.ts, lib/marketplaces/*", "Reservasi stok, sync, order pull, adapter")
        ContainerDb(cache, "In-memory cache", "lib/db.ts", "Objek DB tunggal, dibagi semua request")
    }
    ContainerDb(file, "data/db.json", "JSON file", "Seluruh state termasuk token OAuth")

    Rel(seller, ui, "HTTPS")
    Rel(seller, actions, "POST (form)")
    Rel(cron, routes, "GET + Bearer")
    Rel(ui, cache, "readDB()")
    Rel(actions, erp, "call")
    Rel(routes, erp, "call")
    Rel(erp, cache, "readDB/writeDB")
    Rel(cache, file, "rewrite seluruh file tiap mutasi")
    Rel(erp, mp, "fetch, sinkron di dalam request")
```

### 1.4 Penilaian singkat

Yang sudah benar dan layak dipertahankan:

- Pemisahan adapter marketplace di balik interface `MarketplaceAdapter` (`lib/marketplaces/types.ts:8-20`). Ini cikal bakal anti-corruption layer.
- Model "reserved vs on-hand" dan rumus `available = onHand - reserved` (`lib/erp.ts:12-17`) adalah model yang benar untuk ERP omnichannel.
- Flag `stockReserved`/`stockDeducted` pada order membuat transisi status idempoten secara lokal (`lib/erp.ts:58`, `lib/erp.ts:63`).
- Validasi state OAuth via cookie (`app/api/auth/[channel]/callback/route.ts:14-18`).

Yang menghalangi produksi: tidak ada identitas/tenant, penyimpanan tidak transaksional dan tidak bisa multi-instance, integrasi berjalan di dalam request user, tidak ada impor listing di mode live (sehingga inti produk tidak berfungsi di live), dan varian produk tidak dimodelkan. Rinciannya di bagian 4.

---

### 1.5 Pembaruan November 2026: Cloudflare Workers + D1

Bagian 1.1 sampai 1.4 menggambarkan commit `c4cf2e1`. Sekarang produksi berjalan di Cloudflare Workers (`@opennextjs/cloudflare`, `wrangler.jsonc`) dan penyimpanan punya dua backend yang dipilih otomatis:

| Backend | Kapan | Cara kerja |
| --- | --- | --- |
| File JSON (`lib/db.ts`) | Tanpa binding `DB`: `next dev`, test, cPanel | Seperti dulu: file `data/db.json`/`users.json`, lock lintas proses. |
| D1 (`lib/store/`) | Di Worker dengan binding `DB` | Satu baris per dokumen (`db`, `users`) di tabel `documents`, JSON gzip. Snapshot dimuat per request (`loadSnapshot()` di `getDB()`, `lib/auth/access.ts`, login, route handler); `readDB()`/`writeDB()` tetap sinkron atas snapshot itu. Mutasi lewat `mutate()` (semua wrapper action, cron, callback OAuth): muat segar, jalankan, simpan dalam satu `batch()` dengan `version = version + 1`; trigger `documents_version_check` membatalkan penulis yang basi, lalu aksi diulang sekali. `readDB()` tanpa snapshot dan `writeDB()` di luar `mutate()` melempar error, bukan diam-diam salah. |

Batasnya: satu baris D1 ~2 MB (data demo ~32 KB gzip; penyimpanan ditolak di atas ~1,9 MB) dan setiap aksi menulis ulang seluruh dokumen. Jalur ke tabel sebenarnya: pindahkan entitas satu per satu dari dokumen ke tabel D1 mengikuti skema bagian 2.2 (mulai dari `orders`/`order_items` dan `stock`, yang paling cepat tumbuh), dengan repository async per entitas; `mutate()` tetap menjadi batas transaksi (D1 `batch()`) sampai semua entitas pindah. Detail operasional: [deploy-cloudflare.md](deploy-cloudflare.md).

### 1.6 Pembaruan 19 November 2026: integrasi live siap uji sandbox

Status temuan K2, K3, K5 dan sebagian T4, T5, T6, T7, S4, S5, S8 (bagian 4) setelah perubahan ini. Mode demo tidak berubah.

| Area | Sekarang | Kode |
| --- | --- | --- |
| Impor listing (K2) | `fetchListings(store)` di adapter. Shopee: `get_item_list` (paged, `item_status=NORMAL`) → `get_item_base_info` → `get_model_list` per item bervarian. TikTok 202309: `products/search` (`status: ACTIVATE`) + detail produk untuk nama varian. Setiap varian satu `Listing` (`externalItemId` + `externalModelId`). `importListings()` meng-upsert per varian, mapping otomatis bila seller SKU sama dengan master SKU, menonaktifkan varian yang tidak dikembalikan lagi, lalu push stok untuk SKU yang baru ter-mapping. Tombol **Impor listing** di halaman Listing dan Toko (izin `products.edit`); callback OAuth langsung mengimpor. `copyListing` tetap demo-only. | `lib/marketplaces/*.ts`, `lib/erp.ts` (`importListings`, `applyListings`) |
| Varian (K3) | Item pesanan Shopee membawa `model_id`, line item TikTok dikelompokkan per `sku_id`; `matchListing()` mencocokkan item+model, fallback ke listing level item. `update_stock` Shopee mengirim `model_id` listing (0 untuk item tanpa varian); TikTok hanya mengubah SKU listing itu dan menolak listing lama tanpa `sku_id` pada produk multi-varian. Bundle tetap lewat master SKU bundle. | `lib/erp.ts` (`matchListing`), adapter |
| Token (K5) | Disimpan terenkripsi AES-256-GCM (WebCrypto, kunci dari secret `TOKEN_ENC_KEY`; tanpa kunci: plaintext + peringatan di dev/test, ditolak di production). `liveStore()` mendekripsi dan me-refresh bila sisa < 30 menit (Shopee, refresh token berotasi) atau < 1 hari (TikTok), menyimpan token baru seketika dalam `mutate()` sendiri, berbagi satu refresh untuk pemanggil paralel (per `authGroup`/toko), dan menandai toko `expired` + `tokenError` bila marketplace menolak (timeout/5xx tidak). Halaman Toko menampilkan **Sambungkan ulang**; OAuth ulang memperbarui toko yang ada. | `lib/erp.ts` (`liveStore`), `lib/token-crypto.ts` |
| Sinkron & D1 (K4 parsial, S5 parsial) | Panggilan API di luar `mutate()`: `pullOrders`/`processOrders`/`importListings`/`syncStock` mengambil dulu, lalu menerapkan hasil dalam `mutate()` pendek. Action marketplace (`runMarketplace` di `app/actions.ts`) tidak dibungkus satu `mutate()` di mode live; push stok yang dipicu dari dalam mutasi diantrekan dengan `afterCommit()` sampai mutasi tersimpan. Cron Cloudflare tiap 5 menit (`custom-worker.ts` → `/api/cron/sync`, no-op kecuali `MARKETPLACE_MODE=live`). Belum ada lock cron dan rate limit QPS. | `lib/store/snapshot.ts`, `lib/scheduled.ts` |
| HTTP | Timeout per percobaan (AbortController, 15 detik), retry backoff untuk 429/5xx maks. 3 kali (Retry-After dihormati), error jaringan hanya di-retry untuk request idempoten, parsing JSON aman. | `lib/marketplaces/http.ts` |
| Polling (T4) | Shopee berjalan per jendela 15 hari dari `lastSyncAt`; cursor = `max(update_time)` yang diterima (tidak mundur), atau waktu mulai fetch bila kosong. | `lib/erp.ts` (`syncCursor`) |
| Status (T5, S4) | `IN_CANCEL` tidak lagi `cancelled`: status dan reservasi dibiarkan sampai `CANCELLED`. Status tak dikenal tidak mengubah pesanan yang ada, pesanan baru masuk `unpaid` tanpa reservasi, dan dicatat di log sinkron + `console.warn`. `TO_RETURN` masih `cancelled` (retur tetap lewat modul Retur). | adapter, `applyOrders` |
| Resi & kirim (T6, T7 parsial) | Resi yang baru muncul diambil ulang di sinkron berikutnya (`getTrackingNumber`, maks. 20 pesanan/toko, 14 hari terakhir) dan resi dari data pesanan diperbarui walau status tidak berubah. `shipOrder` Shopee/TikTok idempoten: pesanan yang sudah diatur di marketplace dianggap sukses, error `ship_order` dicek ulang ke status remote. Pickup tetap slot pertama; pengiriman parsial belum ada. | adapter, `fillTrackingNumbers` |
| OAuth (S8 parsial) | Shopee akun utama (`main_account_id` → `shop_id_list`) membuat satu toko per shop; TikTok menyimpan semua toko yang diotorisasi dengan `authGroup` bersama; `addLiveStore` memperbarui token toko yang sudah ada secara eksplisit (keluarga channel TikTok/Tokopedia dianggap sama). Channel TikTok vs Tokopedia diambil dari data toko (`shopChannel()`; tanpa penanda Tokopedia → TikTok Shop, bisa diganti Owner/Admin di kartu toko), bukan dari path URL; `/api/auth/tokopedia` memakai alur dan callback TikTok. | callback route, `addLiveStore` |

Mode live tanpa kunci suatu channel: tombol hubungkan nonaktif ("Kunci X belum diatur") dan sinkron melewati channel itu tanpa log error (`syncable()` di `lib/erp.ts`); toko tanpa token OAuth (sisa demo) tidak pernah disinkron. Halaman Toko: "Cek koneksi API" (Owner/Admin, semua mode; nama secret saja, plus uji kunci TikTok dengan kode otorisasi palsu) dan "Hapus data demo & mulai data asli" (Owner, mode live, konfirmasi ketik `HAPUS DEMO`; data demo dikenali dari id seed yang tetap dan toko tanpa token, data buatan pengguna tetap). Tidak ada penghapusan otomatis.

Yang perlu diverifikasi di sandbox: apakah refresh token Shopee dari otorisasi akun utama boleh dipakai per toko (sekarang setiap toko me-refresh sendiri dengan `shop_id`; bila ditolak, toko lain berstatus `expired` dan cukup disambungkan ulang), bentuk respons `products/search` TikTok untuk harga/inventori, dan kode error Shopee saat `ship_order` dipanggil untuk pesanan yang sudah diproses.

### 1.7 Pembaruan 20 November 2026: multi-tenant dan pendaftaran mandiri

Drack Omni sekarang SaaS multi-tenant: setiap seller mendaftar sendiri (email + kode OTP) dan mendapat **bisnis (tenant)** dengan data terpisah. Model penyimpanan tetap dokumen (bagian 1.5), dipecah per tenant.

**Model data**

| Data | D1 (`documents`) | File backend (dev, test, cPanel) |
| --- | --- | --- |
| Registry bisnis `{id, name, createdAt, liveStores?}` | baris `tenants` | `tenants.json` di folder `USERS_FILE` |
| Akun (semua tenant), tiap akun punya `tenantId` | baris `users` | `users.json` |
| Data ERP tenant #1 (bisnis lama) | baris `db` (tidak dipindah) | `data/db.json` (`ERP_DATA_FILE`, tidak dipindah) |
| Data ERP tenant lain | baris `db:<tenantId>` | `tenants/<tenantId>.json` di sebelah `db.json` |
| Data akun demo | baris `db:demo` | `tenants/demo.json` |
| Kode OTP dan rate limit | tabel `auth_codes`, `auth_rate_events` (migrasi `0002`) | `auth-codes.json` |

Email unik di seluruh tenant (login hanya dengan email). Tenant id acak `b` + 16 hex; divalidasi `^[a-z0-9][a-z0-9_-]{0,47}$` karena menjadi key D1 dan nama file.

**Scoping.** `lib/tenant.ts` menyimpan tenant aktif dalam `AsyncLocalStorage`. Sesi JWT membawa `tenantId`; setiap entry point menjalankan pekerjaannya di `withTenant(session.tenantId, ...)`: `getDB()`/`loadTenantDB()` (halaman dan route export), `guarded()` dan runner action (`inSessionTenant()` di `lib/auth/access.ts`), callback OAuth, dan cron per tenant. `readDB()`/`writeDB()`/`resetDB()` dan `loadSnapshot()`/`mutate()` memakai dokumen tenant itu saja; di luar konteks tenant `readDB()` melempar error (fail closed, bukan jatuh ke data tenant #1). `resolveRole()` menolak sesi yang `tenantId`-nya tidak sama dengan tenant akun, tenant yang tidak ada, akun demo di luar tenant `demo` dan env admin di luar tenant #1. Halaman Pengguna dan `lib/auth/user-admin.ts` hanya melihat dan mengubah akun tenant sendiri (id akun tenant lain dianggap tidak ada). Token lain yang ditandatangani `AUTH_SECRET` (state OAuth, tiket OTP) membawa klaim `typ` dan tidak pernah diterima sebagai sesi. Di test, `tests/setup.ts` memberi tenant cadangan `t1` hanya untuk pemanggilan lib langsung; `tests/tenancy.test.ts` mematikannya.

**Migrasi data lama (otomatis, idempoten).** Tidak ada data yang disalin: tenant #1 (`t1`) memakai baris `db`/file `db.json` yang sudah ada, akun tanpa `tenantId` dibaca sebagai milik `t1`, dan cookie sesi lama tanpa `tenantId` juga `t1`. Registry `tenants` dibuat pada request pertama setelah deploy dari dokumen lama: nama dari `settings.businessName`, atau "Drack Omni"; flag `liveStores` bila ada toko ber-token OAuth. Env admin (`ADMIN_EMAIL`) tetap Owner tenant #1. Migrasi SQL `0002_tenancy_auth_codes.sql` hanya menambah tabel OTP.

**Pendaftaran dan reset password** (`lib/auth/otp.ts`, `otp-store.ts`, `signup.ts`, `app/signup-actions.ts`, halaman `/daftar`, `/daftar/verifikasi`, `/daftar/lengkapi`, `/lupa-password`, `/lupa-password/verifikasi`, `/lupa-password/baru`):

- Kode 6 digit `crypto.randomInt`, disimpan hanya sebagai HMAC-SHA256 (`AUTH_SECRET`) yang terikat ke email dan tujuan; email pun disimpan sebagai HMAC. Berlaku 10 menit, sekali pakai (UPDATE bersyarat `consumed_at IS NULL`), dibandingkan constant-time.
- Maks. 5 percobaan per kode, dihitung **sebelum** membandingkan dengan satu `UPDATE ... WHERE attempts < 5 RETURNING`, jadi tebakan paralel pun tidak bisa lebih dari 5. Kirim: jeda 60 detik per email (UPSERT bersyarat), maks. 5 kode per email per jam, 20 per IP (`CF-Connecting-IP`) per jam; percobaan maks. 60 per IP per jam.
- Anti-enumerasi: email yang sudah terdaftar (termasuk akun demo dan `ADMIN_EMAIL`) menerima email "sudah terdaftar" berisi tautan login dan reset, bukan kode; reset untuk email tanpa akun yang bisa direset menerima email "tidak ada akun". Kode acak tetap disimpan dan dibatasi sama persis, sehingga respons, jeda, dan pesan salah kode identik.
- Setelah kode benar, server memberi tiket JWT 15 menit (cookie `otp_ticket`, httpOnly). Pendaftaran: tiket habis karena email langsung terdaftar. Reset: tiket membawa sidik jari hash password saat itu, jadi tidak berlaku lagi setelah password diganti.
- Pendaftaran membuat tenant baru dengan data **kosong** (`buildEmptyDB()`: pengaturan bawaan dan satu gudang, tanpa data demo) dan user sebagai Owner, lalu login; Dashboard menampilkan langkah awal (hubungkan toko, tambah produk, ajak tim). Di D1 dokumen tenant dibuat dulu, lalu akun dan registry disimpan bersama dalam satu `mutate()`.
- Email lewat Resend (`lib/mail.ts`, `RESEND_API_KEY`, `MAIL_FROM`, header `Idempotency-Key`), template berlogo warna navy/biru (`lib/auth/email-templates.ts`). Tanpa kunci: production menolak dengan pesan jelas; development menulis email ke log server dan halaman verifikasi menampilkan catatan mode pengembangan. Kode tidak pernah ditulis ke log di production.

**Marketplace.** Start OAuth menandatangani cookie state bersama `tenantId` dan `userId` (`lib/auth/oauth-state.ts`); callback menolak state yang diterbitkan untuk tenant atau user lain, lalu menyimpan toko ke tenant sesi dan memberi tenant flag `liveStores`. Refresh token yang sedang berjalan di-key per tenant. Cron (`runSyncAllTenants()` di `lib/erp.ts`) membaca registry, memilih tenant ber-`liveStores` (mode demo: semua tenant terdaftar), maksimal `SYNC_TENANTS_PER_RUN` (bawaan 5) per putaran dengan jendela round-robin yang bergeser tiap slot 5 menit (tanpa cursor tersimpan), dan menjalankan tiap tenant di konteks dan snapshot sendiri; tenant tanpa toko live kehilangan flag. "Hapus data demo" dan "Reset data demo" hanya mengenai tenant sendiri. Akun demo memakai tenant `demo` dengan data contoh sendiri.

**Belum ada / risiko:** satu toko marketplace belum dicegah terhubung ke dua tenant (bagian 3.6), reset password tidak mencabut sesi lain yang masih aktif (JWT 7 hari, tanpa daftar cabut), belum ada hapus/ekspor akun bisnis, dan semua akun ada di satu dokumen `users` (cukup untuk ribuan akun; setelah itu pindahkan ke tabel `users` per baris).

### 1.8 Pembaruan 22 November 2026: pembelian, harga pemasok, dan hutang pemasok

Semua data baru adalah field **opsional** di dokumen tenant (`Supplier.prices`, `lastPrices`, profil, `PurchaseOrder.payments`, `sentAt`, `termsDays`, `Settings.payableBasis`), dibaca dengan nilai bawaan, jadi dokumen lama tetap jalan tanpa migrasi. Semua baca/tulis lewat `readDB()`/`writeDB()` di konteks tenant (bagian 1.7).

**Modul**

| File | Isi |
| --- | --- |
| `lib/inventory/supplier-prices.ts` (murni) | daftar harga, harga terakhir, `suggestedCost`, `priceComparison`, `supplierStats` |
| `lib/inventory/payables.ts` (murni) | hutang per PO, ringkasan, validasi pembayaran, arus kas, CSV |
| `lib/inventory/supplier-profile.ts` (murni) | validasi telepon Indonesia, WhatsApp (harus HP), NPWP 15/16 digit, email |
| `lib/inventory/po-send.ts` (murni) | teks PO, tautan `wa.me` dan `mailto:` |
| `lib/inventory/purchasing.ts` | mutasi: profil, daftar harga, PO, kirim, terima (memperbarui harga terakhir), pembayaran |

**Harga beli otomatis.** Baris PO baru (tambah baris, saran restock, "isi ulang harga") mengambil harga dari: daftar harga pemasok → harga terakhir yang diterima dari pemasok itu (disimpan saat terima barang; data lama dihitung dari riwayat penerimaan) → HPP produk. Perbandingan harga per SKU memakai urutan yang sama per pemasok dan menandai yang termurah (halaman Saran restock, detail produk untuk peran yang boleh membuka Pembelian, detail pemasok). Saran restock tetap memakai pemasok utama, tapi menampilkan alternatif yang lebih murah.

**Kirim PO.** Halaman cetak `/purchasing/[id]/print` (A4, hitam di atas putih, "Unduh PDF" = dialog cetak browser). Tombol WhatsApp dan email membuka `wa.me`/`mailto:` di perangkat pengguna dengan teks terisi; server tidak mengirim email. Memakai salah satunya, atau mencentang "sudah saya kirim" saat memesan, mengisi `sentAt`.

**Dasar hutang (keputusan).** Bawaan: hutang PO = **nilai barang yang sudah diterima** (qty diterima × harga beli), karena faktur pemasok mengikuti kiriman dan barang yang belum datang belum jadi kewajiban; pembayaran sebelum barang datang tercatat sebagai DP. Owner/Admin bisa memilih "nilai PO saat dipesan" di halaman Hutang pemasok. Jatuh tempo = tanggal penerimaan pertama (atau tanggal PO untuk dasar nilai dipesan) + termin pemasok, termin dibekukan di PO saat dipesan. Total bayar tidak boleh melebihi nilai PO (nilai diterima bila PO sudah ditutup) kecuali dikonfirmasi; PO batal yang sudah dibayar berstatus "Perlu refund" sampai refund dari pemasok dicatat.

**Keuangan (keputusan).** Pembayaran ke pemasok adalah **arus kas keluar, bukan biaya**. Laba rugi sudah membebankan HPP saat barang terjual, jadi pembayaran pemasok tidak masuk laba rugi (agar barang yang sama tidak dihitung dua kali). Halaman Laba rugi menampilkan kartu "Arus kas ke pemasok" terpisah untuk periode yang sama; halaman Hutang pemasok menampilkan pembayaran terakhir.

**Akses.** Halaman `/finance/payables` dan CSV-nya butuh `finance.view`; catat/hapus pembayaran dan ganti dasar hutang butuh `finance.manage` (Owner/Admin). Gudang tetap bisa mengelola PO dan profil pemasok, tapi tidak melihat bagian pembayaran, hutang, atau rekening, dan field rekening dari form diabaikan untuk perannya. Antrian kerja Dashboard menampilkan "Hutang pemasok jatuh tempo" hanya untuk peran keuangan dan hanya bila ada.

### 1.9 Pembaruan 26 November 2026: fitur AI (Gemini)

Fitur AI aplikasi Android (`app/src/main/java/com/example/ai/`) dibawa ke web dengan prompt Bahasa Indonesia yang sama maksudnya, disesuaikan ke model data web. Semua di server; browser tidak pernah melihat kunci atau memanggil Gemini.

**Modul (`lib/ai/`)**

| File | Isi |
| --- | --- |
| `config.ts` | env dibaca per panggilan: `GEMINI_API_KEY`, `GEMINI_MODEL_FAST` (bawaan `gemini-3.5-flash-lite`), `GEMINI_MODEL_BALANCED` (bawaan `gemini-3.8-flash`), `AI_CALLS_PER_HOUR` (30), `AI_MOCK` (dev saja) |
| `gemini.ts` | REST `POST …/v1beta/models/{model}:generateContent`, kunci di header `x-goog-api-key`, `responseMimeType=application/json` + `responseSchema`, timeout 45 detik per percobaan, retry 429/5xx maks. 2 kali (Retry-After dihormati), parse JSON aman, cek struktur jawaban terhadap skema, pesan error Bahasa Indonesia |
| `schema.ts` | skema format Gemini (subset OpenAPI), validator struktur, pembersih teks |
| `run.ts` | `callAi()`: cek kunci → kuota bisnis → panggil → catat pemakaian. Satu-satunya jalan fitur memanggil model |
| `order-agent.ts` | agen pesanan: kandidat, input termask, skema, sanitasi, eksekusi dengan validasi ulang |
| `sku-mapping.ts`, `forecast.ts` (murni), `insights.ts` (murni), `seo.ts` (murni), `service.ts` | fitur lain |
| `store.ts`, `types.ts` | `DB.ai` (opsional): rencana (10 terakhir), log audit (300), saran mapping terakhir, ramalan terakhir, insight per hari (12), saran SEO (20), pemakaian per hari (62 hari) |

Halaman `/ai` (Agent pesanan), `/ai/mapping`, `/ai/forecast`, `/ai/insight`, `/ai/seo` dalam hub **AI**; pintu masuk dari Pesanan, Listing (banner belum di-mapping), Saran restock, detail produk, dan tile **Insight AI** di Dashboard. Action di `app/ai-actions.ts`.

**Data yang dikirim ke model (minimal)**

| Fitur | Dikirim | Tidak pernah dikirim |
| --- | --- | --- |
| Agent pesanan | maks. 15 pesanan terlama (Perlu Diproses; Belum Bayar / Siap Kirim bila dicentang): id internal, no. pesanan, status, channel, manual atau bukan, kurir, gudang, **kota pembeli**, umur (jam), sudah reservasi, ada resi, status bayar (manual); per item SKU, qty, stok bebas di gudang pesanan; daftar gudang (id, nama, kota); batas stok menipis | nama, telepon, alamat pembeli, catatan, harga, token toko, kunci apa pun |
| Mapping SKU | maks. 30 listing aktif belum di-mapping (id, channel, judul, harga, SKU penjual) dan maks. 200 produk (SKU, nama, kategori, harga jual, varian, bundle) | HPP, stok, data toko |
| Ramalan stok | maks. 25 SKU yang terjual: SKU, nama, kategori, tersedia, dalam perjalanan, lead time, terjual 7/30 hari, deret 14 hari, laju, hari sampai habis, jumlah pesan hasil hitungan | pesanan, pembeli, harga beli |
| Insight | agregat periode (7/30/90 hari) dan periode sebelumnya: total, per channel, per toko (nama toko), 8 SKU teratas, deret harian/mingguan, jumlah per status, jumlah SKU menipis dan listing belum di-mapping | baris pesanan, pembeli |
| SEO | satu produk: SKU, nama, kategori, harga jual, berat, varian, stok tersedia, kota gudang, maks. 6 judul listing yang ada, keunggulan yang diketik penjual (maks. 300 karakter) | HPP, data toko |

**Aturan keamanan**

- Agen hanya mengusulkan. Tidak ada yang berjalan tanpa pengguna mencentang usulan dan menekan **Jalankan yang dipilih** (dengan konfirmasi). Rencana disimpan; keputusan diambil dari rencana tersimpan, bukan dari request.
- Hanya tiga aksi maju yang ada: `CONFIRM_PAYMENT` (Belum Bayar → Perlu Diproses), `ARRANGE_SHIPMENT` (→ Siap Kirim), `HAND_TO_COURIER` (→ Dalam Pengiriman). Pembatalan dan perubahan harga tidak ada di skema maupun di eksekutor. Keputusan tak dikenal, duplikat, pesanan yang tidak dinilai, dan keputusan yang tidak cocok dengan status menjadi `HOLD`; jawaban yang tidak bisa dipakai menghasilkan rencana dengan semua pesanan `HOLD`.
- Sebelum setiap aksi dicek ulang terhadap data terbaru: izin `orders.process`, umur rencana (maks. 24 jam), status sama dengan saat analisis, semua item ter-mapping, stok (bebas untuk konfirmasi bayar, fisik untuk kirim), dan di mode live konfirmasi bayar hanya untuk pesanan manual (status bayar marketplace mengikuti marketplace). Eksekusi lewat fungsi yang sudah ada: `markManualPaid`/`changeOrderStatus`, `processOrders` (panggilan marketplace di luar `mutate()`), `changeOrderStatus(shipped)`; konfirmasi bayar dan serah kurir mengecek dan mengubah dalam satu `mutate()`.
- Hasil per pesanan ditulis ke rencana, log audit AI (waktu, pengguna, aksi, hasil) dan catatan pesanan ("Atur pengiriman dijalankan oleh X atas usulan AI").
- Mapping: saran hanya untuk listing yang belum di-mapping dan SKU yang ada; menerima mengecek ulang lalu memanggil `mapListing`. Ramalan: angka dihitung kode (rumus di `lib/ai/forecast.ts`), AI hanya boleh menggeser jumlah pesan ±50 %; **Buat PO dari saran** memakai `poFromSuggestionsAction` yang sama dengan Saran restock. SEO: tidak pernah dikirim ke marketplace; **Terapkan** hanya mengganti `Listing.title` lokal (impor listing berikutnya menimpanya). Insight: halaman menampilkan angka hitungan sistem di samping teks AI.
- Semua hasil AI berlabel "Dibuat oleh AI, periksa sebelum menjalankan". Semua baca/tulis lewat `readDB()`/`writeDB()`/`mutate()` di konteks tenant; rencana tenant lain tidak ditemukan.

**Kontrol biaya**

- Izin baru `ai.use` (Owner, Admin). Gudang dan CS tidak melihat menu AI dan action-nya menolak. Setiap halaman juga butuh izin dari hal yang diubahnya (`orders.process`, `products.edit`, `inventory.adjust`, `reports.view`).
- Maks. `AI_CALLS_PER_HOUR` (30) panggilan per bisnis per jam bergulir, dihitung sebelum memanggil (percobaan yang gagal juga dihitung), disimpan seperti rate limit auth: D1 `auth_rate_events` bucket `ai:<tenantId>` atau file `auth-codes.json`. Tanpa migrasi.
- Satu panggilan per tombol, data dibatasi (15 pesanan, 30 listing, 25 SKU), `maxOutputTokens` per fitur, insight di-cache per periode per hari.
- Pemakaian: `DB.ai.usage[hari][fitur] = {calls, errors, inputTokens, outputTokens}` dan log `[ai] tenant=… feature=… model=… ok=… in=… out=… ms=…`. Prompt dan jawaban tidak pernah ditulis ke log.

**Tanpa kunci** halaman AI menampilkan "AI belum diaktifkan (GEMINI_API_KEY)", tombol AI nonaktif, tidak ada request dan kuota tidak terpakai. **`AI_MOCK=1`** memberi jawaban contoh tetap untuk uji UI di `next dev`; di build production `NODE_ENV` di-inline sebagai `production` sehingga mock tidak bisa dinyalakan. Test: `tests/ai.test.ts` (fetch di-mock).

### 1.10 Pembaruan 3 Desember 2026: absensi & gaji tim, persetujuan PO

Dua fitur baru, dengan konsep yang terinspirasi modul HR/absensi/pembelian Odoo tetapi implementasinya sendiri (tidak ada kode Odoo). Semua data adalah field **opsional** di dokumen tenant, dibaca dengan nilai bawaan, jadi dokumen lama jalan tanpa migrasi; semua baca/tulis lewat `readDB()`/`writeDB()` di konteks tenant.

**Modul**

| File | Isi |
| --- | --- |
| `lib/team/types.ts`, `store.ts` | `DB.team` (opsional): karyawan, absen, penggajian, kasbon, aturan jam kerja, log audit (500 terakhir), status kunci kiosk |
| `lib/team/time.ts` (murni) | jam dinding Asia/Jakarta (UTC+7 tanpa DST) dengan aritmetika biasa, sama di server UTC, test, dan Cloudflare |
| `lib/team/attendance.ts` (murni) | absen masuk/pulang, status hari ini, rekap bulanan, tambah/koreksi/hapus oleh Owner/Admin (teraudit) |
| `lib/team/pin.ts`, `kiosk.ts` | hash PIN kiosk dan rate limit; satu ketukan kiosk |
| `lib/team/payroll.ts` (murni) | hitung gaji, baris manual, kasbon, status draft → disetujui → dibayar, pengeluaran gaji, CSV |
| `lib/team/employees.ts` | validasi dan simpan karyawan, PIN, aturan jam kerja |
| `lib/team/seed.ts` | data demo dan "Hapus data demo" untuk tim |
| `lib/approvals.ts` (murni) | aturan persetujuan PO |
| `app/team-actions.ts`, `app/approval-actions.ts` | server action (cek sesi, izin, tenant) |

**Halaman.** Hub Admin mendapat Absensi (`/team/attendance`), Karyawan (`/team`, `/team/[id]`) dan Gaji tim (`/team/payroll`, `/team/payroll/[id]`, slip `/team/payroll/[id]/slip/[employeeId]`, CSV `/team/payroll/[id]/export`). Kiosk `/kiosk` ada di luar shell aplikasi (tanpa navigasi) untuk tablet gudang. Persetujuan PO: kartu di detail PO, tag di daftar PO, halaman `/purchasing/approvals` (antrean, riwayat, aturan), jumlah di notifikasi top bar, tab Stok, dan Antrian kerja Dashboard (hanya untuk yang boleh menyetujui).

**Izin.** `team.attendance` (semua peran): absen sendiri, rekap sendiri, kiosk. `team.manage` (Owner, Admin): karyawan, tarif, PIN, absensi semua orang, koreksi, kasbon, penggajian. Gudang dan CS tidak pernah melihat tarif atau gaji; `PATH_PERMISSION` urut `/team/attendance` → `/team` → `/kiosk`, jadi `/team/payroll/...` tertutup bagi mereka, dan route CSV mengecek izin sendiri.

**Aturan absensi**

- Satu shift terbuka per karyawan. Absen masuk kedua saat shift masih terbuka ditolak ("sudah absen masuk pukul 07:55"). Shift yang terbuka lebih lama dari `maxShiftHours` (bawaan 16 jam) dianggap **lupa absen pulang**: tetap terbuka, ditandai di layar, dihitung hadir dengan 0 jam sampai dikoreksi, dan absen masuk baru diizinkan. Absen pulang untuk shift seperti itu ditolak dengan pesan minta koreksi.
- Shift milik tanggal Jakarta saat absen masuk, jadi shift malam 22:00–06:00 adalah satu hari 8 jam. Karyawan bisa punya jam mulai shift sendiri (`Employee.shiftStart`).
- Terlambat: absen masuk pertama hari itu dibanding jam mulai shift + toleransi (bawaan 08:00, 10 menit), dihitung di lingkaran 24 jam (masuk sampai 12 jam sebelum mulai = tidak telat). Lembur: menit kerja per hari di atas `shiftHours` (bawaan 8). Jam kerja hanya dari shift yang sudah ditutup.
- Hari yang ditandai cuti/sakit/izin menolak absen masuk. Hanya Owner/Admin yang menandai.
- Koreksi butuh alasan; nilai sebelum/sesudah disimpan di `AttendanceEntry.edits` dan di log audit tim, begitu juga tambah dan hapus. Jam pulang lebih awal dari jam masuk dibaca sebagai hari berikutnya.

**Kiosk.** Tablet login dengan akun apa pun yang punya `team.attendance` (disarankan akun Gudang/CS khusus tablet, bukan akun Owner, karena sesi tablet bisa membuka menu lain sesuai perannya). Karyawan memilih nama lalu memasukkan PIN 4–6 angka; kiosk hanya menampilkan nama, posisi dan status hari ini. PIN disimpan sebagai `scrypt$salt$hash` atas HMAC-SHA256(`AUTH_SECRET`, tenant, id karyawan, PIN), jadi dokumen tenant yang bocor saja tidak cukup untuk menebak PIN, dan hash tidak berlaku di tenant lain. PIN sama semua atau berurutan ditolak. Rate limit di dokumen tenant: 5 PIN salah per karyawan dalam 15 menit mengunci karyawan itu 15 menit; 20 PIN salah di seluruh tenant dalam 15 menit mengunci kiosk. Percobaan salah dikembalikan sebagai hasil (bukan exception) supaya tetap tersimpan. Data demo: PIN semua karyawan demo `2468`, ditampilkan di kiosk hanya di tenant demo.

**Penggajian (per bulan kalender)**

- Gaji pokok: bulanan = tarif, pro rata hari kalender bila mulai kerja di tengah bulan; harian = tarif × hari hadir (cuti/sakit/izin tidak dibayar otomatis; tambahkan tunjangan bila perlu); per jam = tarif × jam normal. Lembur = tarif lembur × jam lembur (per jam tidak dibayar dua kali).
- Baris manual: tunjangan, bonus (+), potongan (−), bayar kasbon (−, maksimal sisa kasbon yang belum dipotong di penggajian lain). **Tidak ada perhitungan PPh21 atau BPJS**; UI dan slip menulis "Potongan PPh21/BPJS dimasukkan manual".
- `gaji bersih = kotor − potongan − kasbon` (di slip); `biaya gaji = kotor − potongan` (ke keuangan). Kasbon adalah uang dipinjamkan, bukan biaya; sisa kasbon = kasbon − potongan kasbon di penggajian yang sudah dibayar.
- Draft (hitung ulang dari absensi, baris manual tetap) → disetujui (angka dikunci, bisa dibuka lagi) → dibayar. Satu penggajian per periode. Gaji bersih negatif ditolak.

**Gaji ke laba rugi (keputusan).** "Tandai dibayar" membuat **satu** pengeluaran kategori `gaji` sebesar biaya gaji, bertanggal tanggal bayar, dengan `Expense.payrollRunId`. Penggajian yang sudah dibayar tidak bisa dibayar atau dihapus lagi, jadi tidak ada pengeluaran ganda dari sistem. Risiko yang tersisa adalah Owner yang juga mencatat gaji manual: bila ada pengeluaran `gaji` tanpa `payrollRunId` di bulan periode atau bulan bayar, pembayaran ditolak dengan daftar pengeluaran itu sampai Owner menghapus yang sama di Pengeluaran atau mencentang "bukan gaji periode ini" (konfirmasi tercatat di riwayat penggajian). Data demo sengaja punya satu pengeluaran gaji manual, jadi peringatan ini terlihat di demo.

**Persetujuan PO**

- Aturan di `Settings.purchaseApproval` (tidak ada = mati, bawaan untuk semua tenant kecuali tenant demo): wajib persetujuan untuk PO dengan total **di atas** batas Rp, opsional semua PO buatan staf Gudang, opsional Admin boleh menyetujui. Hanya Owner yang mengubah aturan.
- PO tetap berstatus `draft` selama menunggu; persetujuan ada di `PurchaseOrder.approval` (state, pengaju, penyetuju, alasan, log), jadi daftar PO, hutang pemasok dan laporan tidak berubah. `PurchaseOrder.createdBy` dicatat oleh action pembuatan (manual dan saran restock).
- Alur: draft → Ajukan → **menunggu persetujuan** → disetujui → Pesan (`placePurchaseOrder` memanggil `assertPlaceable`), atau ditolak dengan alasan wajib → ubah → ajukan lagi.
- Penyetuju: Owner, atau Admin bila diizinkan. Admin tidak bisa menyetujui PO yang ia buat atau ajukan sendiri; Owner bisa.
- Persetujuan mengikat isi PO (`poKey`: pemasok, gudang, setiap SKU/qty/harga). `updateDraft` dan `addPoLine` memanggil `onPoEdited`, yang mengembalikan PO yang sudah disetujui ke menunggu dengan catatan di riwayat; `effectiveState` juga menganggap persetujuan basi bila isi berubah, sebagai pengaman kedua.
- Saat aturan dimatikan tidak ada yang diblokir, PO yang tadinya menunggu bisa langsung dipesan, dan jumlah antrean 0. PO lama tanpa `createdBy` hanya kena aturan batas nilai.

**Test.** `tests/team-attendance.test.ts` (absen, lembur/telat, koreksi, PIN, rate limit kiosk), `tests/team-payroll.test.ts` (hitung bulanan/harian/per jam, kasbon, siklus, pengeluaran + peringatan duplikat, CSV, seed), `tests/approvals.test.ts` (aturan, penyetuju, persetujuan ulang, mati, alur lewat action, isolasi tenant), `tests/team-actions.test.ts` (izin, absen sendiri, kiosk, koreksi teraudit, bayar, isolasi tenant).

### 1.11 Pembaruan 3 Desember 2026: satuan beli, batch & kedaluwarsa, biaya tambahan, min/max, dropship, produksi, barcode

Konsepnya mengikuti modul inventori ERP umum (satuan, lot/kedaluwarsa, landed cost, reordering rule, dropship, BoM, GS1), implementasinya ditulis sendiri. Semua data baru adalah field **opsional** di dokumen tenant (`Product.unit/purchaseUnits/trackLots/dropship/barcodeType`, `PurchaseOrderLine.uom/uomFactor/packCost/orderId`, `PurchaseOrder.dropship`, `OrderItem.dropship`, `Order.lotPicks`, `StocktakeLine.lots`, `Settings.barcodePrefix`, `DB.lots/landedCosts/reorderRules/boms/productions`), dibaca dengan nilai bawaan, jadi dokumen lama jalan tanpa migrasi. Semua baca/tulis lewat `readDB()`/`writeDB()` di konteks tenant (bagian 1.7). Action di `app/stock-pro-actions.ts`. Test: `tests/inventory-pro.test.ts`, `tests/inventory-pro-access.test.ts`.

**Satuan beli** (`lib/inventory/uom.ts`, murni). Produk punya satuan dasar (bawaan `pcs`) dan maks. 5 satuan beli dengan isi (karton = 24, lusin = 12, kodi = 20). Stok, pesanan, mutasi, dan baris PO selalu dalam satuan dasar; baris PO yang dipesan per karton menyimpan `uom`, `uomFactor` dan harga per karton (`packCost`), sedangkan `unitCost` = harga karton ÷ isi (boleh desimal, 4 angka). Nilai baris = `round(qty × unitCost)`, jadi 2 karton @ Rp100.000 tetap Rp200.000 (dipakai di total PO, hutang, nilai diterima). Penerimaan diisi per karton + pcs lepas dan dikonversi ke pcs, sehingga HPP rata-rata tertimbang tetap per pcs. Halaman PO, pesan WhatsApp/email, dan cetak menampilkan kedua satuan ("2 karton (48 pcs)"). Saran restock memesan per satuan beli pertama bila jumlahnya pas.

**Batch & kedaluwarsa** (`lib/inventory/lots.ts`, murni; halaman `/lots`). Hanya untuk produk dengan "Lacak batch & kedaluwarsa". Baris stok (SKU × gudang) tetap sumber stok fisik dan dipesan; lot membagi stok fisik itu: `Σ lot.qty = stockRow.onHand`, dijaga oleh setiap operasi yang memindahkan stok (terima PO, kirim pesanan, penyesuaian, transfer, opname, retur, produksi). Lot kedaluwarsa bila tanggalnya sebelum hari ini (Asia/Jakarta) atau ditandai manual; stoknya tetap tercatat tapi `tersedia = fisik − dipesan − kedaluwarsa` (`stockOf`, stok bundle, push marketplace), jadi listing ikut turun pada sinkron berikutnya (cron memanggil `syncStock()` untuk semua SKU). Pengiriman pesanan mengambil lot FEFO (tanggal terdekat, tanpa tanggal terakhir, lot kedaluwarsa hanya bila tidak ada yang lain) dan mencatatnya di `Order.lotPicks` dan catatan mutasi; pick list wave menampilkan saran FEFO. Terima PO wajib no. lot + tanggal kedaluwarsa (satu lot per SKU per penerimaan); scan label GS1-128 mengisinya. Penyesuaian manual lebih longgar: tanpa lot masuk ke lot `MANUAL-yymmdd` tanpa tanggal, keluar tanpa lot memakai FEFO. Transfer memindahkan lot (tanda kedaluwarsa ikut). Opname dihitung per lot; total tanpa lot tetap boleh (selisih ke lot MANUAL / FEFO). Retur kembali ke lot asal pesanan. Menyalakan pelacakan menaruh stok yang ada di lot `AWAL-yymmdd`. Dashboard menampilkan "Lot kedaluwarsa" dan "Lot segera kedaluwarsa" (30 hari) di antrian kerja. Produk tanpa pelacakan tidak pernah menyentuh modul ini.

**Biaya tambahan / landed cost** (`lib/inventory/landed-costs.ts`, `allocation.ts`; halaman `/landed-costs`, Owner/Admin dengan izin baru `inventory.valuation`). Alur: draft (PO yang sudah menerima barang, baris biaya ongkir/bea/lain, metode) → pratinjau alokasi → posting. Dasar per baris PO yang diterima: nilai, jumlah, atau berat (jumlah × `weightGram`; bila semua 0 jatuh ke nilai, lalu jumlah). Bagian dibulatkan ke rupiah dengan sisa terbesar sehingga jumlahnya tepat. Posting: `HPP baru = round((stok semua gudang × HPP lama + bagian) ÷ stok)`; unit yang sudah terjual tidak dihitung ulang, bila stok habis HPP tetap dan bagian tercatat "tidak terserap". Setiap SKU mendapat mutasi nilai `landed_cost` (delta 0, `valueDelta`) sebagai jejak audit; biaya yang sudah diposting final. Biaya dengan vendor (pemasok, mis. forwarder) punya hutang dan pembayaran sendiri dengan aturan yang sama dengan hutang PO, tampil di detail PO, halaman Hutang pemasok, dan detail biaya (bayar butuh `finance.manage`).

**Aturan min/max** (`lib/inventory/reorder.ts`, murni). Per SKU per gudang: bila `tersedia + dalam perjalanan (PO ke gudang itu) < min`, pesan `max − posisi`; jumlah per SKU dinaikkan ke minimal order pemasok utama lalu dibulatkan ke satuan beli pertama. `restockPlan()` memakai aturan bila ada (`basis: "rule"`) dan tetap menghitung ramalan (`forecastQty`), sehingga halaman Saran restock menampilkan keduanya. Atur di halaman produk atau massal di Saran restock.

**Dropship** (`lib/inventory/dropship.ts`; halaman `/dropship`). Produk ditandai dropship dari satu pemasok dengan angka stok (dari info pemasok atau manual). Saat pesanan pertama kali dipesan, pemasok dibekukan di baris pesanan (`OrderItem.dropship`) dan `physicalLines()` melewatinya, jadi stok sendiri tidak pernah dipesan/dikurangi, packing dan pick list tidak memuatnya, dan pesanan campuran tetap jalan biasa untuk baris lainnya. Baris dropship masuk PO dropship draft pemasok itu (satu per pemasok, satu baris per baris pesanan dengan `orderId`), angka stok dropship berkurang; pembatalan menghapus barisnya dan mengembalikan angkanya. PO dropship tidak bisa diterima ke gudang: setelah dipesan, resi dari pemasok dicatat per pesanan (penerimaan tanpa mutasi stok, hutang mengikuti; resi diisi ke pesanan bila kosong). Push marketplace untuk SKU dropship = angka stok dropship. Mengubah produk ke dropship ditolak selama masih ada pesanan yang memesan stok sendiri, untuk bundle, komponen bundle, dan bahan produksi.

**Produksi (BoM)** (`lib/inventory/production.ts`; halaman `/production`). Resep: produk jadi ← bahan × jumlah + biaya tambahan per unit. Order produksi (draft → selesai/batal) mengecek semua bahan di satu gudang (tersedia tanpa lot kedaluwarsa), mengurangi bahan (lot FEFO), menambah stok produk jadi (lot wajib bila dilacak), dan `HPP run = Σ HPP bahan × jumlah + biaya tambahan`, dirata-rata dengan stok produk jadi yang ada. Mutasi `production`. Bisa dibuat = minimum `floor(tersedia ÷ kebutuhan)`. Berbeda dari bundle (dijual bersama, stok dihitung dari komponen); halaman menjelaskannya.

**Barcode & GS1** (`lib/inventory/barcodes.ts`, murni; halaman `/labels`). Validasi digit cek EAN-13/UPC-A (GTIN), Code 128 untuk teks; EAN-13 internal dari awalan (bawaan `200`, rentang toko GS1) untuk produk tanpa barcode. Label A4 3×7/3×8 dan thermal 58/80 mm dengan nama, SKU, harga, dan barcode SVG yang digambar sendiri (pola EAN dan Code 128 set B/C). Scan packing dan opname menerima barcode (termasuk bentuk GTIN-14), opname dan terima PO membaca GS1-128 (AI 01 GTIN, 10 lot, 17/15 tanggal, 30/37 jumlah; dengan atau tanpa kurung, FNC1 sebagai GS).

**Akses.** `inventory.valuation` (baru, Owner/Admin): `/landed-costs` dan kartu biaya di PO. Gudang (`inventory.adjust`): penerimaan dengan lot, buang/tandai lot, opname per lot, produksi dan resep, PO dropship dan resi, aturan min/max, membuat EAN-13 dari halaman label. Pengaturan produk (satuan, pelacakan lot, barcode, dropship) butuh `products.edit`. `/lots` dan `/labels` bisa dilihat dengan `inventory.view`.

**Demo.** Kaos kaki per lusin/karton, hijab per kodi (PO diterima 3 kodi), serum niacinamide berbatch dengan lot dekat kedaluwarsa dan satu lot ditandai kedaluwarsa di Surabaya, biaya tambahan (ongkir + asuransi, dibagi per berat) dari forwarder pada dua PO, aturan min/max, tumbler dropship dari UD Rupa Aksesori dengan satu pesanan di PO dropship draft, dan resep gift box (satu produksi selesai, satu draft). Semua barcode demo EAN-13 dengan digit cek valid.

### 1.12 Pembaruan 3 Desember 2026: penjualan & pelanggan

Enam fitur penjualan untuk pesanan manual, kasir dan pelanggan B2B. Konsepnya terinspirasi modul CRM, sale, loyalty, pricelist, account dan repair Odoo, tetapi implementasinya sendiri (tidak ada kode Odoo). Semua data ada di `DB.sales` dan `Order.sales` yang **opsional** dan dibaca dengan nilai bawaan (`lib/sales/store.ts`), jadi dokumen tenant lama jalan tanpa migrasi. Semua baca/tulis lewat `readDB()`/`writeDB()` di konteks tenant; aksi server ada di `app/sales-actions.ts` dan memeriksa sesi, peran dan izin (`guarded`) sebelum menulis.

**Modul**

| File | Isi |
| --- | --- |
| `lib/sales/types.ts`, `store.ts` | tipe dan akses `DB.sales`: pelanggan, grup, daftar harga, voucher, promo, poin, pajak, penawaran, faktur, servis |
| `lib/sales/customers.ts` (murni) | normalisasi nomor HP, cocokkan/buat pelanggan, statistik, segmen, samarkan nomor, CSV |
| `lib/sales/pricelists.ts` (murni) | harga per grup: harga tetap atau % dari harga dasar per SKU, tingkatan jumlah |
| `lib/sales/loyalty.ts` (murni) | saldo poin, aturan voucher, promo otomatis (beli X gratis Y, potongan di atas Rp N) |
| `lib/sales/checkout.ts` (murni) | mesin harga kasir dan pesanan manual (urutan dan aturan gabungan di bawah) |
| `lib/sales/quotes.ts`, `invoices.ts`, `receivables.ts` (murni) | penawaran, faktur penuh/sebagian, pembayaran, umur piutang, CSV |
| `lib/sales/tax.ts` (murni) | hitung DPP/PPN, pengaturan PKP, rekap PPN keluaran/masukan, CSV |
| `lib/service/repairs.ts` (murni), `service.ts` | tiket servis, alur status, suku cadang, pesanan servis |
| `lib/sales/service.ts` | penulisan (server-only), termasuk ubah penawaran jadi pesanan lewat `setStatus` |

**Pelanggan (CRM ringan).** Pesanan manual dan transaksi kasir dengan nomor HP dicocokkan ke pelanggan lewat nomor yang dinormalisasi (`62…`); nomor baru membuat pelanggan baru, nama saja tidak pernah dicocokkan. Pembeli marketplace hanya ditautkan manual lewat identitas yang sudah ada di pesanan (`storeId|buyerName`, sudah disamarkan marketplace); tidak ada data pribadi tambahan yang disimpan. Statistik (total belanja = subtotal pesanan, tanpa ongkir dan PPN), segmen (baru, langganan, tidur 90 hari) dan CSV dihitung dari pesanan. Privasi: Gudang tidak punya `customers.view`; di servis nomor HP tampil tersamar (`0812-****-7781`), di pesanan alamat tetap tampil karena dibutuhkan untuk kirim.

**Poin, voucher, promo.** Hanya untuk kasir dan pesanan manual; pesanan marketplace tidak pernah melewati mesin harga. Urutan di `priceCart`: (1) harga daftar harga per baris, Owner/Admin boleh mengubahnya (`price.override`), peran lain diabaikan server; (2) satu promo otomatis, yang paling besar; (3) satu voucher, yang tidak "boleh digabung" menggantikan promo; (4) diskon kasir; (5) tukar poin, dibatasi persen maksimal; (6) PPN. Pemakaian voucher dan saldo poin dihitung dari pesanan yang tidak dibatalkan, jadi membatalkan pesanan otomatis mengembalikan kuota dan poin. Poin didapat dari DPP (setelah potongan, tanpa PPN dan ongkir) dan baru dihitung saat pesanan terhitung penjualan.

**Pendapatan dan laba rugi.** `Order.subtotal` tetap berarti omzet bersih: setelah semua potongan dan tanpa PPN (DPP bila PKP); `Order.total` = barang termasuk PPN + ongkir. `buildPnl` tidak berubah dan otomatis mengurangi omzet dengan potongan dan mengeluarkan PPN. Aturan pengakuan omzet tetap sama dengan pesanan lain: dihitung pada tanggal pesanan begitu pesanan dibayar/diproses (bukan saat faktur). Pesanan dari penawaran langsung berstatus Perlu Diproses dengan status bayar Belum bayar, jadi omzetnya tercatat sekali saat konversi; faktur dan pembayaran hanya mengubah piutang, tidak pernah omzet.

**Penawaran → pesanan → faktur → piutang.** Penawaran memakai daftar harga grup pelanggan, punya tanggal berlaku (lewat = kedaluwarsa, tidak bisa dikonversi), bisa dicetak/PDF dan dikirim lewat tautan WhatsApp/mailto (pola sama dengan kirim PO). Konversi memeriksa stok bebas lalu memesan stok lewat `setStatus` seperti pesanan manual lunas. Faktur dibuat dari pesanan, penuh atau sebagian per baris; diskon dan PPN dibagi sesuai nilai barang dan faktur terakhir mengambil sisanya, sehingga jumlah semua faktur sama persis dengan total pesanan. Jatuh tempo = tanggal faktur + tempo pelanggan (atau grup). Pembayaran DP/cicilan/pelunasan tidak boleh melebihi sisa; begitu semua faktur lunas dan menutup total, pesanan menjadi Lunas. Halaman Piutang menampilkan umur (belum jatuh tempo, 1–30, 31–60, 61–90, >90 hari), pesanan tempo yang belum ditagih, CSV, dan dashboard menampilkan antrean "Piutang lewat jatuh tempo".

**PPN & rekap faktur pajak.** Pengaturan: PKP atau tidak (bawaan tidak; seed tenant demo menyalakannya), NPWP, tarif (bawaan 11%, dapat diubah karena aturan tarif efektif bisa berubah) dan harga termasuk/belum termasuk PPN. Termasuk: DPP = harga × 100/(100+tarif), dibulatkan ke rupiah, PPN = sisanya; belum termasuk: PPN = DPP × tarif, dibulatkan. PPN tampil di struk, penawaran, faktur dan pesanan. Rekap per periode: PPN keluaran dari pesanan yang memuat PPN (tanggal pesanan, sama dengan laba rugi), PPN masukan dari penerimaan PO yang ditandai "harga termasuk PPN" (`PurchaseOrder.ppnRate`, opsional, plus nomor faktur pajak pemasok; hutang pemasok tidak berubah karena harga PO sudah termasuk PPN). CSV satu baris per dokumen dengan kolom yang mudah diketik ulang di e-Faktur/Coretax. Tidak ada integrasi DJP; label di layar "bantuan rekap", bukan SPT.

**Servis & garansi.** Tiket menyimpan pelanggan, barang/no. seri, keluhan, garansi atau tidak, tanggal terima, pesanan asal (opsional). Status: diterima → diagnosis → tunggu suku cadang → selesai → diserahkan, atau ditolak. Suku cadang ditambahkan oleh Gudang (`repairs.parts`), stok bebas dicek saat ditambahkan. Saat ditandai selesai dibuat pesanan servis (manual, status Selesai): suku cadang dipotong dari stok lewat `setStatus` (dengan mutasi stok), biaya jasa jadi baris tanpa SKU, dan faktur dibuat bila ada yang ditagih. Garansi: suku cadang Rp0 tetapi HPP-nya tetap masuk laba rugi. Struk servis bisa dicetak.

**Izin.** Izin baru: `customers.view/manage`, `quotes.manage`, `invoices.manage`, `receivables.manage`, `tax.view`, `sales.config`, `price.override`, `repairs.view/manage/parts`. Owner/Admin: semua. CS: pelanggan, penawaran (termasuk konversi), servis; tanpa faktur, pembayaran piutang, rekap PPN. Gudang: lihat servis dan suku cadang saja. Halaman ada di hub "Penjualan" (`NAV_HUBS`).

**Seed demo.** Pelanggan di grup Reseller/Grosir/Member, daftar harga reseller dengan tingkatan, voucher (aktif, khusus kategori, kedaluwarsa), dua promo, satu penawaran → pesanan → faktur dengan DP, satu faktur lewat jatuh tempo, penawaran terkirim dan draft, dua tiket servis, dan satu SKU suku cadang (`SPR-BAT-SR626`).

**Test.** `tests/sales.test.ts` (pencocokan nomor HP, poin, aturan voucher dan promo, gabungan, daftar harga, alur penawaran → faktur → pembayaran termasuk faktur sebagian, umur piutang, PPN termasuk/belum dan pembulatan, rekap PPN, servis, laba rugi, isolasi tenant) dan `tests/sales-permissions.test.ts` (matriks izin, aksi server per peran, preview keranjang read-only).

## 2. Domain model, bounded context, dan skema produksi

### 2.1 Bounded context

Domain ini punya aturan bisnis nyata (invariant stok, state machine pesanan, idempotensi integrasi), jadi layak dimodelkan, tapi bukan alasan untuk microservices. Usulan: **modular monolith** dengan enam modul yang punya batas tegas di kode (`lib/<context>/`), satu database, satu skema per konteks secara logis (prefix tabel cukup).

| Context | Tanggung jawab | Aggregate utama | Invariant yang dijaga |
| --- | --- | --- | --- |
| **Identity** | Tenant (seller/perusahaan), user, membership, role, audit | `Tenant`, `User` | Setiap baris data milik tepat satu tenant; setiap mutasi punya aktor. |
| **Catalog** | Master SKU, bundle/kit, listing marketplace, varian listing, mapping | `Sku`, `Listing` | Satu varian listing dipetakan ke 0..1 SKU atau 1 bundle; SKU unik per tenant. |
| **Inventory** | Gudang, saldo stok, ledger mutasi, reservasi, transfer, opname | `InventoryBalance` (per SKU x gudang), `Reservation` | `reserved >= 0`; setiap perubahan saldo punya baris ledger; satu reservasi per baris pesanan. |
| **Orders** | Pesanan, baris, paket/pengiriman, retur, riwayat status | `Order` | Status bergerak sesuai state machine; status channel yang lebih tua tidak menimpa yang lebih baru. |
| **Channels** (Integrations) | Akun toko, token, webhook inbox, cursor polling, outbox push stok, rate limit | `ChannelAccount`, `StockPushTarget` | Satu toko marketplace hanya terhubung ke satu tenant; satu refresh token dipakai satu kali. |
| **Reporting** | Read model omzet/laba, HPP per penjualan, biaya platform aktual | (read model, bukan aggregate) | Angka historis tidak berubah saat master data diedit. |

Context map:

```mermaid
flowchart LR
    subgraph Upstream eksternal
      SH[Shopee API]
      TT[TikTok Shop API]
    end
    CH[Channels<br/>ACL + adapter]
    OR[Orders]
    IN[Inventory]
    CA[Catalog]
    RE[Reporting]
    ID[Identity]

    SH -- webhook/poll --> CH
    TT -- webhook/poll --> CH
    CH -- "ChannelOrderObserved (model internal)" --> OR
    CH -- "ListingObserved" --> CA
    OR -- "OrderPaid / OrderShipped / OrderCancelled / ReturnReceived" --> IN
    CA -- "resolve varian -> SKU/bundle" --> OR
    IN -- "AvailabilityChanged(sku)" --> CH
    CA -- "MappingChanged(listing_variant)" --> CH
    OR -- events --> RE
    IN -- events --> RE
    ID -. tenant_id, actor .-> OR & IN & CA & CH
```

Keputusan penting di peta ini:

- **Channels adalah anti-corruption layer.** Status mentah Shopee/TikTok (`READY_TO_SHIP`, `AWAITING_COLLECTION`, ...) tidak bocor ke Orders. Status mentah tetap disimpan (`channel_status`) untuk debugging, tapi logika bisnis hanya membaca status internal.
- **Orders tidak menyentuh saldo stok langsung.** Orders memancarkan event; Inventory yang menerapkan reservasi/deduksi dalam transaksi yang sama (in-process, bukan lewat broker) sehingga konsistensi tetap kuat. Pemisahan ini tentang kepemilikan kode, bukan jaringan.
- **Pesanan marketplace adalah fakta, bukan permintaan.** ERP tidak bisa menolak pesanan yang sudah dibayar pembeli. Maka "mencegah oversell" berarti (a) push stok yang benar secepat mungkin dan (b) mencatat oversell secara eksplisit saat terjadi, bukan memblokir insert pesanan. Constraint keras (`on_hand >= reserved`) hanya berlaku untuk mutasi manual.

### 2.2 ERD (PostgreSQL)

```mermaid
erDiagram
    tenants ||--o{ memberships : has
    users ||--o{ memberships : has
    tenants ||--o{ warehouses : owns
    tenants ||--o{ skus : owns
    tenants ||--o{ channel_accounts : owns

    skus ||--o{ bundle_components : "is bundle"
    skus ||--o{ bundle_components : "is component"

    channel_accounts ||--o{ listings : has
    listings ||--o{ listing_variants : has
    listing_variants }o--o| skus : "mapped to"

    skus ||--o{ inventory_balances : ""
    warehouses ||--o{ inventory_balances : ""
    inventory_balances ||--o{ stock_movements : "ledger"
    order_lines ||--o{ stock_reservations : ""
    inventory_balances ||--o{ stock_reservations : ""

    channel_accounts ||--o{ orders : receives
    orders ||--o{ order_lines : has
    orders ||--o{ order_status_history : has
    orders ||--o{ packages : "shipped in"
    packages ||--o{ package_lines : has
    order_lines ||--o{ package_lines : ""
    orders ||--o{ returns : has
    returns ||--o{ return_lines : has
    order_lines }o--o| listing_variants : "from"
    order_lines }o--o| skus : "resolved to"
    orders ||--o{ order_fees : "settlement"

    channel_accounts ||--o{ webhook_inbox : receives
    channel_accounts ||--o{ sync_cursors : has
    listing_variants ||--o| stock_push_targets : "push state"
    tenants ||--o{ audit_log : ""

    tenants { uuid id PK
      text name
      text plan
      timestamptz created_at }
    users { uuid id PK
      citext email UK
      text password_hash_or_idp_sub }
    memberships { uuid tenant_id PK,FK
      uuid user_id PK,FK
      text role "owner|admin|staff|warehouse|viewer" }
    warehouses { uuid id PK
      uuid tenant_id FK
      text code
      text name
      bool is_default }
    skus { uuid id PK
      uuid tenant_id FK
      text code "unique per tenant"
      text name
      text kind "simple|bundle"
      bigint cost_idr
      bigint price_idr
      int weight_gram
      bool active }
    bundle_components { uuid bundle_sku_id PK,FK
      uuid component_sku_id PK,FK
      int qty }
    channel_accounts { uuid id PK
      uuid tenant_id FK
      text channel "shopee|tiktok|tokopedia"
      text external_shop_id
      text shop_cipher
      text region
      text status "active|reauth_required|disconnected"
      bytea access_token_enc
      bytea refresh_token_enc
      timestamptz access_expires_at
      timestamptz refresh_expires_at
      int token_version
      bool auto_sync
      int stock_push_percent }
    listings { uuid id PK
      uuid channel_account_id FK
      text external_item_id
      text title
      text status }
    listing_variants { uuid id PK
      uuid listing_id FK
      text external_variant_id "Shopee model_id / TikTok sku_id"
      text seller_sku
      uuid sku_id FK "nullable"
      bigint price_idr }
    inventory_balances { uuid tenant_id
      uuid sku_id PK
      uuid warehouse_id PK
      int on_hand
      int reserved
      bigint version }
    stock_movements { bigint id PK
      uuid tenant_id
      uuid sku_id
      uuid warehouse_id
      int d_on_hand
      int d_reserved
      text kind
      text ref_type
      uuid ref_id
      text idempotency_key UK
      uuid actor_user_id
      timestamptz at }
    stock_reservations { uuid id PK
      uuid order_line_id FK
      uuid sku_id
      uuid warehouse_id
      int qty
      text state "active|consumed|released"
      timestamptz expires_at }
    orders { uuid id PK
      uuid tenant_id
      uuid channel_account_id FK
      text external_order_id
      text status
      text channel_status
      timestamptz channel_updated_at
      uuid warehouse_id
      bigint subtotal_idr
      bigint shipping_fee_idr
      bigint total_idr
      bool needs_attention
      bigint version
      timestamptz created_at }
    order_lines { uuid id PK
      uuid order_id FK
      text external_line_id
      uuid listing_variant_id FK
      uuid sku_id FK "nullable = unmapped"
      int qty
      bigint unit_price_idr
      bigint unit_cost_idr_snapshot
      text stock_state "none|reserved|consumed|released|unmapped" }
    packages { uuid id PK
      uuid order_id FK
      text external_package_id
      text tracking_no
      text courier
      text status
      timestamptz shipped_at }
    package_lines { uuid package_id PK,FK
      uuid order_line_id PK,FK
      int qty }
    returns { uuid id PK
      uuid order_id FK
      text external_return_id
      text status
      text disposition "restock|damaged|lost" }
    return_lines { uuid return_id PK,FK
      uuid order_line_id PK,FK
      int qty }
    order_status_history { bigint id PK
      uuid order_id FK
      text from_status
      text to_status
      text source "webhook|poll|user"
      timestamptz at }
    order_fees { uuid order_id PK,FK
      text fee_type PK
      bigint amount_idr }
    webhook_inbox { bigint id PK
      text channel
      text dedupe_key UK
      uuid channel_account_id
      jsonb payload
      text state "pending|done|failed|dead"
      int attempts
      timestamptz received_at }
    sync_cursors { uuid channel_account_id PK
      text resource PK "orders|returns|listings"
      timestamptz high_watermark
      timestamptz last_run_at }
    stock_push_targets { uuid listing_variant_id PK
      bool dirty
      int last_pushed_qty
      int last_observed_remote_qty
      timestamptz last_pushed_at
      timestamptz next_attempt_at
      int attempts
      text last_error }
    audit_log { bigint id PK
      uuid tenant_id
      uuid actor_user_id
      text action
      jsonb before_after
      timestamptz at }
```

### 2.3 Kunci, constraint, dan indeks

```sql
-- Identitas eksternal: idempotensi ingest
CREATE UNIQUE INDEX ux_channel_accounts_shop   ON channel_accounts (channel, external_shop_id);
CREATE UNIQUE INDEX ux_listings_ext            ON listings (channel_account_id, external_item_id);
CREATE UNIQUE INDEX ux_listing_variants_ext    ON listing_variants (listing_id, external_variant_id);
CREATE UNIQUE INDEX ux_orders_ext              ON orders (channel_account_id, external_order_id);
CREATE UNIQUE INDEX ux_order_lines_ext         ON order_lines (order_id, external_line_id);
CREATE UNIQUE INDEX ux_skus_code               ON skus (tenant_id, code);

-- Invariant stok
ALTER TABLE inventory_balances ADD CONSTRAINT ck_reserved_nonneg CHECK (reserved >= 0);
-- on_hand boleh negatif HANYA lewat jalur pesanan marketplace (oversell tercatat), bukan mutasi manual;
-- jalur manual memakai UPDATE bersyarat (lihat 2.4).
CREATE UNIQUE INDEX ux_reservation_line_sku    ON stock_reservations (order_line_id, sku_id) WHERE state = 'active';
CREATE UNIQUE INDEX ux_movements_idem          ON stock_movements (idempotency_key);

-- Query operasional
CREATE INDEX ix_orders_tenant_status_created   ON orders (tenant_id, status, created_at DESC);
CREATE INDEX ix_orders_attention               ON orders (tenant_id) WHERE needs_attention;
CREATE INDEX ix_order_lines_unmapped           ON order_lines (listing_variant_id) WHERE sku_id IS NULL;
CREATE INDEX ix_listing_variants_sku           ON listing_variants (sku_id) WHERE sku_id IS NOT NULL;
CREATE INDEX ix_movements_sku_at               ON stock_movements (tenant_id, sku_id, at DESC);
CREATE INDEX ix_push_due                       ON stock_push_targets (next_attempt_at) WHERE dirty;
CREATE INDEX ix_inbox_pending                  ON webhook_inbox (received_at) WHERE state = 'pending';
CREATE INDEX ix_reservations_expiry            ON stock_reservations (expires_at) WHERE state = 'active' AND expires_at IS NOT NULL;
```

Uang disimpan sebagai `bigint` rupiah (IDR tidak punya sen dalam praktik marketplace). Semua tabel tenant-scoped punya `tenant_id` dan dilindungi Row Level Security (ADR-005).

### 2.4 Ledger stok dan pencegahan oversell di bawah konkurensi

**Pendekatan: ledger append-only + saldo sebagai proyeksi yang diperbarui dalam transaksi yang sama.**

| Opsi | Kelebihan | Kekurangan |
| --- | --- | --- |
| Counter saja (seperti MVP: `StockRow.onHand/reserved`) | Sederhana, baca cepat | Tidak bisa diaudit; bug tidak bisa direkonstruksi; MVP bahkan tidak mencatat reservasi di ledger (`lib/types.ts:95`) |
| Ledger saja (saldo = `SUM(delta)`) | Audit sempurna | Baca saldo mahal; constraint "tidak boleh negatif" sulit ditegakkan tanpa lock |
| **Ledger + counter dalam satu transaksi** (dipilih) | Audit lengkap, baca O(1), constraint lewat UPDATE bersyarat, rekonsiliasi `SUM(ledger) = counter` bisa dijalankan sebagai job | Dua tulisan per mutasi; disiplin: counter hanya boleh diubah oleh fungsi Inventory |

Aturan:

1. **Setiap perubahan `on_hand` atau `reserved` = satu baris `stock_movements`** dengan `d_on_hand`, `d_reserved`, `kind` (`receive`, `adjust`, `opname`, `transfer_out`, `transfer_in`, `reserve`, `release`, `consume`, `return_restock`, `oversell`), dan `idempotency_key` unik.
2. **Idempotency key deterministik** dari sumber kejadian, misalnya `order_line:{id}:reserve`, `order_line:{id}:consume:pkg:{package_id}`, `return_line:{id}:restock`, `adjust:{client_request_id}`. Event yang diproses dua kali (webhook duplikat, retry job, double-click) menghasilkan `ON CONFLICT DO NOTHING` dan tidak mengubah saldo.
3. **Mutasi manual memakai UPDATE bersyarat** (atomik, tanpa read-modify-write di aplikasi):

   ```sql
   -- keluar barang / transfer out: gagal bila stok tersedia tidak cukup
   UPDATE inventory_balances
      SET on_hand = on_hand - $qty, version = version + 1
    WHERE tenant_id = $t AND sku_id = $sku AND warehouse_id = $wh
      AND on_hand - reserved >= $qty
   RETURNING on_hand, reserved;
   -- 0 baris => tolak dengan pesan "stok tersedia tidak cukup"
   ```
4. **Reservasi dari pesanan selalu diterapkan** (pesanan adalah fakta). Bila setelah reservasi `reserved > on_hand`, tandai `orders.needs_attention = true` dan tulis movement `kind='oversell'` dengan `d_*=0` sebagai penanda. Operator memutuskan: alihkan gudang, restock, atau batalkan di marketplace.
5. **Transaksi multi-SKU mengunci baris dalam urutan deterministik** (`ORDER BY sku_id, warehouse_id` lalu `SELECT ... FOR UPDATE`) untuk menghindari deadlock antar dua pesanan berisi SKU yang sama.
6. **Optimistic versioning untuk edit dari UI** (`orders.version`, `inventory_balances.version`): form membawa versi yang dilihat user; UPDATE `WHERE version = $v`. Ini menangkap kasus "dua staf memproses pesanan yang sama" tanpa lock panjang.
7. **Event channel diurutkan dengan `channel_updated_at`**: update pesanan hanya diterapkan bila `incoming.update_time >= orders.channel_updated_at` (lihat 3.4).
8. **Bundle**: reservasi pada bundle di-expand ke komponen pada saat reservasi; `available(bundle) = min(floor(available(component)/qty))`.

Ketersediaan yang di-push ke marketplace dihitung per **gudang yang melayani toko** (bukan total semua gudang seperti `lib/erp.ts:12-17`), dikurangi buffer, dan minimal 0:

```
push_qty(variant) = floor( sum_{wh in fulfilment_wh(account)} max(0, on_hand - reserved) * pct / 100 )
```

Untuk tahap awal cukup satu gudang fulfilment per channel account; alokasi multi-gudang per pesanan masuk Fase 3.

---

## 3. Arsitektur integrasi

### 3.1 Target container

```mermaid
C4Container
    title Drack Omni - Container (target produksi)
    Person(seller, "Seller / staf")
    System_Ext(mp, "Shopee / TikTok Shop API")
    System_Ext(idp, "Identity provider / email", "Login, magic link, OAuth Google")

    Container_Boundary(sys, "Drack Omni") {
        Container(web, "Web app", "Next.js 16 (App Router, Server Actions, proxy.ts)", "UI, mutasi user, webhook receiver, OAuth callback")
        Container(worker, "Worker", "Node, kode domain yang sama", "Proses inbox, push stok, polling rekonsiliasi, refresh token, ship order")
        Container(sched, "Scheduler", "cron di queue (pg-boss schedule)", "Enqueue job berkala per channel account")
        ContainerDb(pg, "PostgreSQL", "RLS per tenant", "Data domain + webhook_inbox + outbox/job tables")
        Container(kms, "Secret/KMS", "Cloud KMS atau libsodium + master key", "Enkripsi token toko")
    }

    Rel(seller, web, "HTTPS, sesi login")
    Rel(mp, web, "Webhook / push", "HTTPS + signature")
    Rel(web, pg, "SQL (transaksi pendek)")
    Rel(worker, pg, "SQL + SKIP LOCKED")
    Rel(worker, mp, "API calls, rate-limited")
    Rel(worker, kms, "decrypt token")
    Rel(web, idp, "auth")
    Rel(sched, pg, "insert job")
```

Prinsip: **web app tidak pernah memanggil API marketplace di jalur request user**, kecuali OAuth code exchange. Semua panggilan keluar lewat worker, sehingga timeout, rate limit, dan retry tidak bergantung pada request browser. Server Action hanya menulis state + menandai pekerjaan dalam transaksi yang sama (outbox).

Catatan Next.js 16 (dicek di `node_modules/next/dist/docs/`):

- Middleware sekarang bernama **Proxy** (`proxy.ts`, runtime Node secara default). Pakai untuk redirect halaman ke login, tapi **jangan jadikan satu-satunya pemeriksaan**: dokumentasi data-security menegaskan Server Action bisa dipanggil langsung via POST dan pengecekan di level halaman tidak berlaku untuk action, sehingga setiap action/DAL wajib memverifikasi sesi dan tenant sendiri (`01-app/02-guides/data-security.md`, bagian "Built-in Server Actions Security features").
- Bila web app dijalankan multi-instance self-hosted, set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` agar ID/closure action konsisten antar instance (`data-security.md`, "Overwriting encryption keys").
- Webhook receiver adalah Route Handler (`app/api/webhooks/[channel]/route.ts`) yang membaca body mentah dengan `await req.text()` sebelum parse JSON, karena signature dihitung atas byte mentah.

### 3.2 Alur ingest pesanan: webhook + rekonsiliasi

```mermaid
sequenceDiagram
    autonumber
    participant MP as Marketplace
    participant WH as Web: /api/webhooks/[channel]
    participant DB as PostgreSQL
    participant W as Worker
    participant API as Marketplace API

    MP->>WH: POST push (order status change)
    WH->>WH: verifikasi signature atas raw body
    WH->>DB: INSERT webhook_inbox ON CONFLICT (dedupe_key) DO NOTHING
    WH-->>MP: 200 OK (< 1 detik, tanpa logika bisnis)
    W->>DB: SELECT ... FROM webhook_inbox WHERE state='pending' FOR UPDATE SKIP LOCKED
    W->>API: get_order_detail / orders/{id} (ambil state terbaru, payload webhook hanya pemicu)
    W->>DB: BEGIN; upsert order + lines (guard channel_updated_at); terapkan efek stok (idempotency key); tandai stock_push_targets dirty; inbox.state='done'; COMMIT
    Note over W,DB: Kegagalan: attempts++, backoff, setelah N kali state='dead' + alert
    loop setiap 10-15 menit per channel account
      W->>API: search orders update_time in [high_watermark - overlap, now]
      W->>DB: upsert sama seperti di atas; majukan high_watermark = max(update_time terlihat)
    end
```

Detail:

- **Webhook hanya pemicu, bukan sumber kebenaran.** Worker selalu mengambil detail pesanan terbaru dari API. Ini membuat urutan dan duplikasi webhook tidak relevan, dan menangani payload webhook yang tidak lengkap.
- **Shopee Push** *(verifikasi)*: header `Authorization` berisi HMAC-SHA256 dengan partner key atas `url + "|" + raw_body`; kode push yang relevan antara lain status pesanan dan nomor resi. Dedupe key: `shopee:{shop_id}:{code}:{ordersn}:{update_time}`.
- **TikTok Shop webhook** *(verifikasi)*: header `Authorization` berisi HMAC-SHA256 dengan app secret atas `app_key + raw_body`; tipe yang relevan: perubahan status order, perubahan status reverse order (retur/pembatalan), update paket, deauthorization toko. Dedupe key: `tts:{shop_id}:{type}:{order_id}:{timestamp}`.
- **Rekonsiliasi polling tetap wajib** karena webhook bisa hilang. Cursor disimpan per `(channel_account, resource)` di `sync_cursors.high_watermark` = **`max(update_time)` yang benar-benar diterima**, bukan jam dinding setelah fetch. Jendela dipecah per maksimum yang diizinkan API (Shopee: 15 hari) dan diulang sampai mencapai `now`, sehingga tidak ada celah (memperbaiki temuan T4).
- **Retur/reverse order** diambil sebagai resource terpisah (`returns`), bukan dipetakan ke `cancelled`.
- **Backfill saat onboarding**: pesanan yang sudah `shipped/completed` sebelum `channel_accounts.connected_at` diimpor untuk laporan tetapi **tidak** memotong stok (stok awal berasal dari opname), memperbaiki temuan S2.

### 3.3 Push stok: outbox "dirty flag" + coalescing + rate limit

Masalah MVP: kuantitas dihitung saat pemicu, dikirim berurutan di dalam request, dan dua sinkronisasi paralel bisa tiba di marketplace dalam urutan terbalik (temuan T1). Desain target:

1. Setiap transaksi yang mengubah `available` suatu SKU (reservasi, deduksi, retur, adjust, mapping berubah, buffer berubah) dalam **transaksi yang sama** menjalankan:
   ```sql
   UPDATE stock_push_targets t SET dirty = true, next_attempt_at = now()
     FROM listing_variants v
    WHERE v.id = t.listing_variant_id AND v.sku_id = ANY($affected_skus);
   ```
   (Bundle: termasuk varian yang dipetakan ke bundle yang memuat SKU tersebut.)
2. Worker mengambil target yang `dirty AND next_attempt_at <= now()` dengan `FOR UPDATE SKIP LOCKED` (satu varian hanya diproses satu worker), **menghitung `push_qty` saat eksekusi**, lalu mengirim. Karena kuantitas dihitung dari state terbaru pada saat kirim dan per-varian diserialisasi, urutan terbalik tidak mungkin terjadi; sepuluh perubahan beruntun menjadi satu panggilan API (coalescing).
3. Sebelum `UPDATE ... SET dirty=false`, cek ulang bahwa tidak ada perubahan baru selama panggilan berlangsung (`WHERE dirty_seq = $seq_saat_diambil`); bila ada, biarkan dirty.
4. **Rate limit per channel account dan per app** (token bucket di Postgres atau in-memory per worker dengan satu worker per partisi). Respons 429/"too many requests" menunda `next_attempt_at` dengan backoff eksponensial + jitter. Error permanen (listing dihapus, varian tidak ada) menandai target `last_error` dan memunculkan tugas di UI, bukan retry selamanya.
5. **Batch** bila API mendukung: Shopee `update_stock` menerima banyak `model_id` per item; TikTok inventory update menerima banyak SKU per produk. Kelompokkan varian per `external_item_id`.
6. **Rekonsiliasi stok harian**: baca stok remote, simpan `last_observed_remote_qty`, tandai dirty bila berbeda dari `push_qty`. Ini menggantikan optimasi "lewati bila sama dengan nilai terakhir yang di-push" (`lib/erp.ts:106`) yang membandingkan dengan tebakan lokal, bukan nilai remote.

### 3.4 Upsert pesanan yang idempoten

```text
upsertChannelOrder(account, remote):
  BEGIN
  order = SELECT ... FROM orders WHERE channel_account_id=$a AND external_order_id=$x FOR UPDATE
  IF order IS NULL: INSERT ... ON CONFLICT (channel_account_id, external_order_id) DO NOTHING; re-select FOR UPDATE
  IF remote.update_time < order.channel_updated_at: COMMIT; RETURN   -- event basi
  upsert order_lines by external_line_id; resolve listing_variant -> sku (null = unmapped, stock_state='unmapped', needs_attention)
  newStatus = mapStatus(remote)          -- ACL, dengan status 'unknown' eksplisit, bukan default 'to_process'
  apply transition effects per line (idempotency key per line):
     paid       -> reserve
     shipped    -> consume per package_line (partial shipment aman)
     cancelled  -> release reservasi aktif; bila sudah consume: tidak ada perubahan stok, tunggu retur
  insert order_status_history; order.channel_updated_at = remote.update_time; version++
  mark affected skus dirty
  COMMIT
```

Status yang diubah user (ship, cancel) dikirim ke marketplace lewat job, lalu state lokal **mengikuti konfirmasi marketplace** (webhook/poll berikutnya). UI menampilkan status "menunggu konfirmasi" selama job berjalan. Ini menghapus konflik dua sumber kebenaran (temuan T6).

Ketika mapping varian ditambahkan belakangan, job `remapUnmappedLines(listing_variant_id)` mencari `order_lines` yang `sku_id IS NULL` pada pesanan yang masih aktif dan menerapkan reservasi/konsumsi yang tertinggal (temuan T3).

### 3.5 Token refresh

- Token disimpan terenkripsi (envelope encryption: data key per tenant dienkripsi KMS master key); hanya worker dan callback OAuth yang bisa decrypt.
- Job `refreshTokens` berjalan tiap 15 menit, memilih akun dengan `access_expires_at < now() + 30 menit`.
- **Single-flight per akun**: `pg_try_advisory_xact_lock(hash(channel_account_id))`. Shopee merotasi refresh token setiap refresh *(verifikasi masa berlaku: access token sekitar 4 jam, refresh token sekitar 30 hari)*, sehingga dua refresh paralel dengan refresh token lama akan membuat salah satu gagal dan bisa mengunci akun. Simpan token baru dan `token_version++` dalam satu transaksi.
- Setiap pemanggilan API mengecek `access_expires_at`; bila hampir habis, minta refresh sinkron (dengan lock yang sama) sebelum memanggil.
- Gagal refresh karena refresh token kedaluwarsa/dicabut: `status='reauth_required'`, hentikan push/poll untuk akun itu, tampilkan banner dan kirim notifikasi. Di MVP ini sudah ada versi sederhananya: `liveStore()` di `lib/erp.ts` (bagian 1.6), dengan single-flight per isolate Worker, bukan advisory lock.
- Webhook deauthorization dari marketplace langsung men-set `disconnected`.

### 3.6 Multi-tenant

> Tenancy versi dokumen sudah berjalan (bagian 1.7). Butir di bawah adalah target untuk skema PostgreSQL.

- **Shared database, shared schema, kolom `tenant_id` + RLS** (ADR-005). Koneksi aplikasi menjalankan `SET LOCAL app.tenant_id = $t` di awal transaksi; policy `USING (tenant_id = current_setting('app.tenant_id')::uuid)`.
- Webhook dan worker tidak punya sesi user: tenant ditentukan dari `channel_accounts` (lookup `channel + external_shop_id`) lalu `SET LOCAL` sebelum menyentuh data domain. Tabel `webhook_inbox` sendiri tidak tenant-scoped sampai di-resolve.
- **Fairness**: antrean job dipartisi per tenant (kolom `tenant_id` di job, worker mengambil round-robin) supaya satu seller dengan 50.000 SKU tidak menahan push stok seller lain. Rate limit marketplace per app partner adalah sumber daya bersama; alokasikan kuota per tenant.
- `ux_channel_accounts_shop (channel, external_shop_id)` global: satu toko hanya terhubung ke satu tenant. Menghubungkan toko yang sudah dimiliki tenant lain harus ditolak dengan pesan jelas (bukan diam-diam memindahkan, seperti `addLiveStore` yang menimpa token record yang ada, `lib/erp.ts:433-439`).
- Satu OAuth TikTok bisa memberi akses ke beberapa toko (misalnya toko TikTok Shop dan Tokopedia). Callback harus membuat satu `channel_account` per toko yang diotorisasi dan menentukan `channel` dari data toko, bukan dari path URL.
- Data pribadi pembeli (nama, kota, alamat) diatur oleh UU PDP (UU 27/2022): simpan minimal yang dibutuhkan untuk label pengiriman, terapkan retensi (misal anonimisasi 90 hari setelah selesai), dan log akses export.

---

## 4. Temuan pada kode saat ini

Skala keparahan: **Kritis** = kehilangan data/uang atau akses tak sah di produksi, atau fitur inti tidak berfungsi; **Tinggi** = oversell atau stok salah dalam skenario umum; **Sedang** = skenario tepi, operasional, atau akurasi laporan; **Rendah** = kebersihan.

### Kritis

**K1. Tidak ada autentikasi/otorisasi di semua entry point.**
`app/actions.ts:8-9` mengakui ini. Semua action bisa dipanggil via POST langsung (dikonfirmasi oleh `node_modules/next/dist/docs/01-app/02-guides/data-security.md`), termasuk `resetDemoAction` yang menghapus seluruh data (`app/actions.ts:167-172`, `lib/db.ts:46-49`), `removeStoreAction` (`app/actions.ts:151-156`), dan `saveSettingsAction`. Export CSV berisi nama dan kota pembeli tanpa pemeriksaan apa pun (`app/(app)/reports/export/route.ts:5-9`). Proteksi Origin/Host bawaan Server Action hanya mencegah CSRF lintas situs, bukan pemanggil anonim.
*Perbaikan:* login + membership + pemeriksaan di DAL setiap action (Fase 1); `resetDemoAction` hanya ada bila `MARKETPLACE_MODE=demo`.

**K2. Mode live tidak pernah mengimpor listing, sehingga stok tidak pernah direservasi atau di-push.**
Interface adapter tidak punya metode untuk mengambil produk/listing (`lib/marketplaces/types.ts:8-20`). Listing hanya dibuat oleh seed (`lib/seed.ts:87`) dan `copyListing` yang menolak mode live (`lib/erp.ts:368-372`). Akibatnya untuk toko live: setiap item pesanan diresolusi ke `sku: null` (`lib/erp.ts:191-192`), reservasi dan deduksi melewati item tanpa SKU (`lib/erp.ts:59`, `lib/erp.ts:65`), dan `syncStock` tidak punya target (`lib/erp.ts:98-101`). Fitur inti (sinkron stok lintas channel) tidak berfungsi sama sekali di live.
*Perbaikan:* `fetchListings(store, cursor)` di adapter (Shopee `get_item_list` + `get_model_list`; TikTok `products/search`) *(verifikasi)*, job impor + UI mapping per varian.
*Status 19 Nov 2026:* diperbaiki, lihat bagian 1.6.

**K3. Varian produk tidak dimodelkan; push stok TikTok memasang qty yang sama ke semua varian.**
`Listing.sku` tunggal (`lib/types.ts:42`) dan `OrderItem` tidak menyimpan id varian (`lib/types.ts:59-65`). Shopee: item pesanan dipetakan dari `item_id` saja, `model_id` diabaikan (`lib/marketplaces/shopee.ts:86`), dan `update_stock` selalu mengirim `model_id: 0` (`lib/marketplaces/shopee.ts:165`), yang salah atau ditolak untuk item bervarian. TikTok: line item dikelompokkan per `product_id` (`lib/marketplaces/tiktok.ts:90`), dan `updateStock` menulis `quantity: qty` yang sama ke **setiap** SKU produk (`lib/marketplaces/tiktok.ts:166`). Produk kaos 5 ukuran dengan stok master 10 akan tampil 10 untuk tiap ukuran, total 50: oversell langsung. Selain itu bundle (contoh nyata di seed: `[BUNDLING] Kaos Basic Isi 2`, `lib/seed.ts:103`) tidak bisa dipetakan karena satu listing hanya ke satu SKU.
*Perbaikan:* tabel `listing_variants`, mapping per varian, `bundle_components` (bagian 2.2).
*Status 19 Nov 2026:* varian dimodelkan per listing (`externalModelId`), pesanan dan push stok per varian; lihat bagian 1.6. Bundle dipetakan lewat SKU bundle (modul inventory).

**K4. Penyimpanan JSON tidak transaksional dan tidak aman multi-instance.**
`load()` menyimpan cache per proses dan tidak pernah membaca ulang file (`lib/db.ts:15-23`); `persist()` menimpa seluruh file (`lib/db.ts:26-31`). Dua instance (atau dev server + skrip cron di proses lain) saling menimpa: last-writer-wins atas seluruh database. `writeDB` tidak punya rollback (`lib/db.ts:39-44`): bila `fn` melempar setelah memutasi objek, cache in-memory sudah berubah tetapi file tidak, sehingga state memori dan disk berbeda sampai mutasi berikutnya menyimpan perubahan setengah jadi itu. Contoh konkret: di `syncStock` listing diperbarui (`lib/erp.ts:117-122`) lalu `db.listings.find(...)!` (`lib/erp.ts:126`) melempar bila listing dihapus (`removeStore`) di antara fase baca dan tulis. `readDB()` juga mengembalikan referensi objek hidup (`lib/db.ts:34-36`), bukan snapshot, sehingga komentar "Read-only snapshot" menyesatkan. Tidak ada `fsync`, sehingga crash setelah `rename` bisa kehilangan tulisan terakhir.
*Perbaikan:* PostgreSQL (ADR-002).
*Status 19 Nov 2026:* di Cloudflare penyimpanan sudah D1 dengan optimistic concurrency (bagian 1.5); panggilan marketplace kini di luar `mutate()` (bagian 1.6).

**K5. Token OAuth plaintext dan tanpa refresh; toko live berhenti sinkron diam-diam.**
Token disimpan apa adanya di `Store` (`lib/types.ts:13-15`, `lib/erp.ts:436`, `lib/erp.ts:441`) dan ikut ter-serialize ke `data/db.json`. Tidak ada kode refresh; status `"expired"` (`lib/types.ts:9`) tidak pernah di-set di mana pun. Dengan masa berlaku access token Shopee yang hanya beberapa jam *(verifikasi)*, semua panggilan live gagal setelah itu dan hanya muncul sebagai baris `syncLogs` (yang juga dipangkas ke 500 entri, `lib/erp.ts:39`).
*Perbaikan:* bagian 3.5.
*Status 19 Nov 2026:* token terenkripsi AES-GCM dan di-refresh otomatis, toko `expired` dengan jalur "Sambungkan ulang"; lihat bagian 1.6. Envelope encryption per tenant (KMS) belum.

### Tinggi

**T1. Push stok bisa tiba dalam urutan terbalik, dan optimasi "skip" membandingkan dengan tebakan lokal.**
`syncStock` menghitung qty lalu `await` panggilan jaringan berurutan di dalam request (`lib/erp.ts:104-113`). Dua pemanggilan paralel (misal cron + adjust manual) bisa mengirim qty untuk listing yang sama dalam urutan terbalik, sehingga nilai lama menang di marketplace. Baris `if (!opts.force && listing.stock === qty) continue;` (`lib/erp.ts:106`) membandingkan dengan nilai yang terakhir **kita** kirim, bukan nilai remote. Skenario: stok 10 sudah di-push dan `listing.stock = 10`. Pembeli membuat pesanan di Shopee (Shopee memotong stoknya sendiri menjadi 9), lalu pesanan dibatalkan sebelum pull berikutnya sehingga ERP tidak pernah melihatnya. Apakah marketplace mengembalikan unit itu ke stoknya bergantung pada aturan channel *(verifikasi)*; ERP tidak tahu. Pada sinkron berikutnya `qty = 10` dan `listing.stock === 10`, sehingga push dilewati, padahal nilai remote bisa berbeda. Hal yang sama terjadi bila seller mengubah stok langsung di Seller Center. Optimasi ini hanya aman bila dibandingkan dengan nilai remote yang diobservasi. Push yang gagal tidak di-retry kecuali kebetulan tersapu cron (`app/api/cron/sync/route.ts:13`).
*Perbaikan:* outbox dirty-flag, qty dihitung saat eksekusi, rekonsiliasi remote (bagian 3.3).

**T2. Oversell per gudang: ketersediaan dihitung total, pemotongan dilakukan per gudang.**
`stockOf` menjumlahkan semua gudang (`lib/erp.ts:12-17`) sehingga marketplace menampilkan total, tetapi setiap pesanan baru selalu direservasi dan dipotong dari `defaultWarehouseId` (`lib/erp.ts:186`) tanpa cek ketersediaan, dan `onHand -= qty` bisa menjadi negatif (`lib/erp.ts:67`). Gudang JKT 0 dan SBY 10: marketplace menampilkan 10, semua pesanan memotong JKT ke negatif. `setOrderWarehouse` memindahkan reservasi tanpa cek ketersediaan di gudang tujuan dan tanpa clamp (`lib/erp.ts:296-297`, `reserved` gudang asal bisa negatif bila data tidak konsisten), dan `warehouseId` dari form tidak divalidasi keberadaannya (`app/actions.ts:59`), sehingga `row()` membuat baris stok hantu (`lib/erp.ts:24-31`).

**T3. Pesanan dengan SKU belum di-mapping hilang dari perhitungan stok secara permanen.**
Item tanpa listing disimpan dengan `listingId: ""` dan `sku: null` (`lib/erp.ts:191-192`). Saat status berubah, item ini dilewati, tetapi order tetap ditandai `stockReserved=true` lalu `stockDeducted=true` (`lib/erp.ts:60`, `lib/erp.ts:70-71`) seolah sudah diproses. Me-mapping listing setelahnya (`lib/erp.ts:357-365`) tidak menerapkan reservasi/deduksi yang tertinggal, dan update pesanan yang sudah ada tidak pernah meresolusi ulang item (`lib/erp.ts:172-179`). Tidak ada indikator di order bahwa ada item yang tidak memotong stok. Laporan menghitung HPP 0 untuk item ini (`lib/analytics.ts:6-7`), sehingga laba terlihat lebih besar.

**T4. Celah polling: pesanan bisa hilang permanen.**
Shopee membatasi jendela ke 15 hari (`lib/marketplaces/shopee.ts:136`), tetapi setelah fetch berhasil `lastSyncAt` di-set ke jam sekarang (`lib/erp.ts:199`). Toko yang tidak tersinkron lebih dari 15 hari (token kedaluwarsa, lihat K5) melompati semua pesanan antara `timeFrom + 15 hari` dan sekarang. Secara umum cursor memakai jam dinding server setelah fetch, bukan `max(update_time)` yang diterima; satu-satunya pengaman adalah overlap 10 menit (`lib/erp.ts:152`), yang tidak cukup bila fetch lama atau jam server/marketplace berbeda.

**T5. Retur dan pembatalan setelah kirim: stok tidak pernah kembali, dan `IN_CANCEL` melepas stok terlalu dini.**
Shopee `TO_RETURN` dan `IN_CANCEL` dipetakan ke `cancelled` (`lib/marketplaces/shopee.ts:67`, `lib/marketplaces/shopee.ts:69`). `setStatus("cancelled")` hanya melepas reservasi bila belum dipotong (`lib/erp.ts:75`); untuk order yang sudah dikirim lalu diretur, barang yang kembali ke gudang tidak pernah ditambahkan, dan tidak ada catatan retur. `IN_CANCEL` adalah permintaan pembatalan yang masih bisa ditolak seller; melepas reservasi saat itu membuka jendela oversell bila pembatalan ditolak. TikTok reverse order (retur/refund) tidak diambil sama sekali; adapter hanya memakai `orders/search`. `StockMovement.reason` tidak punya alasan retur (`lib/types.ts:95`).

**T6. Perubahan status manual hanya lokal di mode live dan bertabrakan dengan status channel.**
`changeOrderStatus` tidak memanggil marketplace (`lib/erp.ts:270-288`). Membatalkan pesanan di ERP melepas reservasi, tetapi pesanan masih aktif di marketplace; pull berikutnya melihat status remote berbeda dan menerapkannya tanpa penjaga urutan (`lib/erp.ts:174-178`), sehingga pesanan berpindah bolak-balik dan stok direservasi ulang. Sebaliknya, menandai `shipped` lokal lalu menerima snapshot remote yang lebih lama (`ready_to_ship`) membuat status mundur sementara `stockDeducted` tetap `true`. Nomor resi hanya diperbarui bila status juga berubah (`lib/erp.ts:176`).

**T7. Atur pengiriman tidak idempoten; pengiriman parsial tidak didukung.**
`processOrders` membaca daftar target, lalu `await` panggilan marketplace, baru menulis (`lib/erp.ts:241-265`). Klik ganda atau dua tab memanggil `shipOrder` dua kali untuk pesanan yang sama. Di Shopee, bila `ship_order` sukses tetapi `get_tracking_number` gagal (`lib/marketplaces/shopee.ts:177-188`), seluruh operasi dianggap gagal, status lokal tetap `to_process`, dan percobaan ulang memanggil `ship_order` lagi yang kemungkinan ditolak karena sudah diproses: pesanan macet. Shopee memilih alamat dan slot pickup pertama tanpa pilihan seller (`lib/marketplaces/shopee.ts:176-181`). TikTok hanya mengirim paket pertama (`lib/marketplaces/tiktok.ts:177`) dan `PARTIALLY_SHIPPING` dipetakan ke `ready_to_ship` untuk seluruh pesanan (`lib/marketplaces/tiktok.ts:67`); tidak ada konsep paket/baris terkirim di model.

### Sedang

**S1. Memutus toko meninggalkan reservasi aktif selamanya.**
`removeStore` menghapus store dan listing, tetapi pesanan dan reservasinya tetap (`lib/erp.ts:420-425`). Reservasi pesanan `to_process`/`ready_to_ship` dari toko itu tidak pernah dilepas, sehingga `available` turun permanen. Pesanan yatim tidak muncul di grafik per channel karena `channelOf` mengembalikan `null` (`lib/analytics.ts:35-37`, `lib/analytics.ts:49`).

**S2. Backfill awal memotong stok untuk pesanan yang sudah dikirim sebelum onboarding.**
Pull pertama mengambil 3 hari terakhir (`lib/erp.ts:152`); pesanan yang sudah `shipped/completed` dibuat dan langsung dipotong (`lib/erp.ts:196` lalu `lib/erp.ts:63-74`). Bila seller baru saja menginput stok hasil opname, barang yang sudah keluar terpotong dua kali.

**S3. Pesanan `unpaid` tidak mereservasi apa pun.**
Hanya `to_process`/`ready_to_ship`/`shipped` yang mereservasi (`lib/erp.ts:55-58`). Selama pembeli belum membayar, channel lain tetap menjual unit yang sama. Untuk SKU stok tipis ini sumber oversell lintas channel. Usulan: soft reservation dengan `expires_at` (kolom sudah disiapkan di `stock_reservations`) yang dilepas otomatis bila pesanan batal karena tidak dibayar.

**S4. Status tak dikenal diam-diam menjadi `to_process`.**
`STATUS_MAP[...] ?? "to_process"` (`lib/marketplaces/shopee.ts:103`, `lib/marketplaces/tiktok.ts:105`). Status baru atau yang tidak terpetakan (misalnya status invoice/pending di Shopee) langsung mereservasi stok dan muncul di antrean proses. Status mentah channel tidak disimpan, sehingga debugging sulit.
*Status 19 Nov 2026:* diperbaiki (dicatat, tidak ditebak), lihat bagian 1.6.

**S5. Pemanggilan API berurutan di dalam request, tanpa rate limit dan tanpa lock cron.**
`syncStock` memanggil API per listing di dalam Server Action (`lib/erp.ts:104-113`); TikTok butuh 2 panggilan per listing (`lib/marketplaces/tiktok.ts:157-168`). Dengan ratusan SKU, sinkron paksa melampaui timeout request dan limit QPS. Endpoint cron tidak punya lock, sehingga run yang tumpang tindih menjalankan pull dan push ganda (`app/api/cron/sync/route.ts:12-13`).

**S6. Laporan laba tidak stabil secara historis.**
HPP dihitung dari `product.cost` saat ini (`lib/analytics.ts:6-7`), sehingga mengedit HPP mengubah laba bulan-bulan lalu. Biaya platform adalah estimasi tarif tetap (`lib/erp.ts:185`, `lib/seed.ts:46-50`), bukan potongan aktual dari data settlement/escrow, dan ongkir subsidi/voucher seller tidak dimodelkan. Usulan: `order_lines.unit_cost_idr_snapshot` dan `order_fees` dari API keuangan marketplace.

**S7. Validasi input yang hilang membuat data hantu.**
`adjustStock` dan `transferStock` menerima SKU/gudang yang tidak ada dan `row()` membuat barisnya (`lib/erp.ts:310`, `lib/erp.ts:329-332`). `defaultWarehouseId` tidak divalidasi (`app/actions.ts:162`), sehingga semua pesanan baru bisa mereservasi di gudang fiktif. `mapListing` tidak mengecek SKU ada (`lib/erp.ts:361`).

**S8. Kelemahan alur OAuth.**
Shopee: bila `shop_id` tidak ada di callback (misalnya otorisasi main account), `Number(undefined)` menjadi `NaN` (`lib/marketplaces/shopee.ts:125`). TikTok: hanya toko pertama yang diambil (`lib/marketplaces/tiktok.ts:134`), padahal satu otorisasi bisa mencakup beberapa toko; `channel` (`tiktok` vs `tokopedia`) ditentukan dari path URL yang dipilih user, bukan dari data toko (`app/api/auth/[channel]/callback/route.ts:23-24`). `addLiveStore` menimpa token record yang sudah ada tanpa memeriksa kepemilikan (`lib/erp.ts:433-439`), yang di sistem multi-tenant berarti pengambilalihan toko. Cookie state memakai `secure: true` (`app/api/auth/[channel]/route.ts:13`) sehingga tidak bekerja di `http://localhost`.

**S9. Data pribadi pembeli tanpa kontrol akses dan retensi.**
Nama dan kota pembeli disimpan tanpa batas waktu dan diekspor tanpa auth (`lib/reports.ts:33`, `app/(app)/reports/export/route.ts:7`). Relevan dengan UU PDP.

### Rendah

- **R1.** Perbandingan `CRON_SECRET` tidak constant-time (`app/api/cron/sync/route.ts:11`). Risiko praktis rendah, mudah diperbaiki dengan `crypto.timingSafeEqual`.
- **R2.** `syncLogs` dipangkas ke 500 entri (`lib/erp.ts:39`): jejak audit hilang. Di produksi pisahkan log integrasi (retensi pendek) dari `audit_log` (retensi panjang).
- **R3.** Ledger MVP tidak mencatat reservasi/pelepasan, hanya perubahan on-hand (`lib/types.ts:95`), sehingga saldo `reserved` tidak bisa direkonstruksi.
- **R4.** Shopee `call()` memanggil `res.json()` tanpa menangani respons non-JSON (HTML error gateway) sehingga pesan error menjadi `SyntaxError` yang tidak informatif (`lib/marketplaces/shopee.ts:54`; pola sama di `lib/marketplaces/tiktok.ts:58`).

---

## 5. Roadmap dan ADR

### 5.1 Roadmap

| Fase | Tujuan | Isi | Kriteria selesai |
| --- | --- | --- | --- |
| **Fase 1: Fondasi aman** (3-4 minggu) | Aman dipasang di internet untuk 1 seller | Auth (sesi + membership + role), pemeriksaan di DAL semua action dan route (K1, S9); `proxy.ts` untuk redirect halaman; PostgreSQL + migrasi (Drizzle atau Prisma) dengan skema bagian 2, `tenant_id` + RLS sejak awal walau baru 1 tenant; ledger + saldo + idempotency key (K4, R3); enkripsi token (K5); validasi input (S7); `resetDemoAction` hanya di demo; skrip migrasi `data/db.json` ke Postgres | Semua action menolak tanpa sesi; uji konkurensi: 50 reservasi paralel untuk SKU stok 10 menghasilkan `reserved` tepat dan `SUM(ledger) = saldo` |
| **Fase 2: Integrasi andal** (4-6 minggu) | Mode live benar-benar menyinkronkan stok | Impor listing + varian + UI mapping (K2, K3); worker terpisah + pg-boss; outbox dirty-flag push stok dengan rate limit (T1, S5); token refresh single-flight (K5); webhook Shopee/TikTok + inbox; polling rekonsiliasi berbasis high watermark (T4); upsert pesanan idempoten dengan penjaga `channel_updated_at` (T6); status tak dikenal eksplisit (S4); aksi ship/cancel lewat job dan idempoten (T7); remap baris unmapped (T3); backfill tanpa potong stok (S2) | Uji end-to-end di sandbox Shopee dan TikTok; webhook duplikat/out-of-order tidak mengubah stok dua kali; push stok p95 < 60 detik setelah pesanan dibayar |
| **Fase 3: Operasi gudang** (4-6 minggu) | Kasus nyata gudang dan retur | Paket dan pengiriman parsial (T7); retur/reverse order dengan disposisi restock/rusak (T5); soft reservation `unpaid` dengan TTL (S3); bundle; gudang fulfilment per toko dan push per gudang (T2); alokasi gudang per pesanan dengan cek ketersediaan; putus toko melepas reservasi atau memblokir bila ada pesanan aktif (S1); penerimaan barang/PO sederhana | Stok gudang tidak pernah negatif tanpa flag oversell; retur restock tercatat di ledger |
| **Fase 4: Skala dan keuangan** (berkelanjutan) | Banyak seller, angka keuangan yang bisa dipercaya | Onboarding multi-tenant self-service, fairness antrean per tenant; settlement/escrow fee aktual dan HPP snapshot (S6); read model laporan (tabel harian yang diperbarui event) atau materialized view; retensi PII; observability (metrik lag push stok, umur inbox, error rate per channel, alert token `reauth_required`); copy listing ke marketplace live dengan mapping kategori/atribut | Laporan bulan lalu tidak berubah setelah edit master data; dashboard SLO integrasi per tenant |

Urutan ini disengaja: Fase 2 tidak berguna tanpa Fase 1 (tidak ada tempat aman untuk token, tidak ada transaksi untuk outbox), dan Fase 3 bergantung pada model varian/paket yang dibangun di Fase 2.

### 5.2 ADR

#### ADR-001: Modular monolith Next.js + proses worker terpisah

**Status**
Proposed

**Context**
Saat ini semua logika berjalan di dalam request Next.js, termasuk panggilan API marketplace yang lambat dan rate-limited (`lib/erp.ts:104-113`, `lib/erp.ts:240-267`). Tim kecil, domain belum stabil, dan satu database cukup untuk skala ratusan seller. Opsi: (a) tetap semua di Next.js dengan `after()` untuk kerja latar; (b) monolith + worker terpisah berbagi kode domain; (c) microservices per context.

**Decision**
Pilih (b). Satu repo, kode domain di `lib/<context>/` tanpa dependensi ke Next.js (tidak mengimpor `next/*` di domain), dua entrypoint: web (Next.js) dan worker (Node script yang menjalankan consumer pg-boss). `after()` dari Next.js tidak dipakai untuk kerja integrasi karena tidak tahan restart dan tidak punya retry; boleh untuk hal ringan seperti logging.

**Consequences**
Lebih mudah: retry, rate limit, dan timeout terlepas dari request user; worker bisa diskalakan terpisah; domain bisa diuji tanpa Next.js. Lebih sulit: dua proses yang harus di-deploy dan dimonitor; hosting serverless murni (tanpa proses long-running) tidak cukup, butuh platform yang mendukung worker (container/VM, atau layanan queue terkelola sebagai pengganti di masa depan). Batas modul dijaga dengan aturan lint import, bukan jaringan; bila disiplin itu gagal, memecah menjadi service nanti lebih mahal.

#### ADR-002: PostgreSQL dengan ledger stok append-only + saldo proyeksi dalam satu transaksi

**Status**
Proposed

**Context**
JSON file tidak transaksional, tidak multi-instance, dan tidak punya rollback (K4). Ledger MVP tidak mencatat reservasi (R3). Konkurensi nyata datang dari webhook paralel, worker, dan beberapa staf. Pesanan marketplace tidak bisa ditolak, sedangkan mutasi manual harus dicegah membuat stok negatif.

**Decision**
PostgreSQL. Setiap perubahan stok menulis satu baris `stock_movements` (dengan `idempotency_key` unik) dan memperbarui `inventory_balances` di transaksi yang sama. Mutasi manual memakai `UPDATE ... WHERE on_hand - reserved >= $qty`; reservasi dari pesanan selalu diterapkan dan oversell ditandai. Lock baris multi-SKU dalam urutan `(sku_id, warehouse_id)`. Edit dari UI memakai optimistic `version`. Job harian memverifikasi `SUM(ledger) = saldo`.

**Consequences**
Lebih mudah: audit lengkap, idempotensi alami untuk retry/webhook duplikat, constraint ditegakkan database. Lebih sulit: setiap mutasi harus lewat satu modul Inventory (counter tidak boleh di-UPDATE langsung dari tempat lain), dua tulisan per mutasi, dan ledger tumbuh terus (partisi bulanan setelah puluhan juta baris). Event sourcing penuh sengaja tidak dipilih: replay seluruh domain tidak dibutuhkan, dan ledger stok sudah memberi auditabilitas pada bagian yang paling penting.

#### ADR-003: Antrean job berbasis PostgreSQL (pg-boss) + outbox dirty-flag untuk push stok

**Status**
Proposed

**Context**
Push stok harus (1) terjadi hanya bila transaksi domain commit, (2) tidak tiba dalam urutan terbalik, (3) menghormati rate limit per toko dan per app, (4) di-retry dengan backoff. Opsi: Redis + BullMQ, layanan terkelola (SQS/Cloud Tasks), atau antrean di PostgreSQL (pg-boss / graphile-worker).

**Decision**
Antrean di PostgreSQL. Penandaan pekerjaan terjadi di transaksi domain yang sama (outbox tanpa relay terpisah). Push stok tidak di-enqueue sebagai "kirim qty X", melainkan sebagai flag `dirty` per varian listing; worker menghitung qty saat eksekusi dan mengambil varian dengan `FOR UPDATE SKIP LOCKED`. Job lain (proses inbox, polling, refresh token, ship order) memakai pg-boss dengan `singletonKey` per channel account bila perlu serialisasi.

**Consequences**
Lebih mudah: atomisitas tanpa dual-write, satu infrastruktur, coalescing alami (10 perubahan menjadi 1 panggilan), urutan terbalik tidak mungkin. Lebih sulit: throughput dibatasi Postgres (cukup untuk ribuan job/detik, jauh di atas kebutuhan; dievaluasi ulang bila tidak); polling worker menambah beban DB ringan. Keputusan ini mudah dibalik: interface `enqueue()` bisa diarahkan ke SQS nanti, sedangkan pola dirty-flag tetap di Postgres.

#### ADR-004: Ingest webhook-first dengan inbox, rekonsiliasi polling, marketplace sebagai sumber kebenaran status pesanan

**Status**
Proposed

**Context**
Polling saja lambat (jeda sampai interval cron) dan punya celah (T4). Webhook saja tidak andal (bisa hilang, duplikat, tidak berurutan). Perubahan status manual lokal bertabrakan dengan status channel (T6).

**Decision**
Webhook diterima oleh Route Handler yang hanya memverifikasi signature dan menyimpan ke `webhook_inbox` (dedupe unik), lalu membalas 200. Worker memproses inbox dengan mengambil detail terbaru dari API. Polling rekonsiliasi per toko tiap 10-15 menit dengan high watermark `max(update_time)`. Status pesanan lokal hanya berubah dari data marketplace; aksi user (atur pengiriman, batalkan) adalah perintah ke marketplace lewat job, dan UI menampilkan "menunggu konfirmasi". Update dengan `update_time` lebih tua dari yang tersimpan diabaikan.

**Consequences**
Lebih mudah: latensi rendah, tahan duplikat dan urutan acak, satu sumber kebenaran. Lebih sulit: setiap webhook memicu satu panggilan API detail (beban rate limit lebih tinggi, dimitigasi dengan coalescing per order dalam jendela beberapa detik); perlu endpoint publik HTTPS yang stabil dan pendaftaran URL webhook di Partner Center masing-masing marketplace; status pesanan di UI tidak berubah seketika saat user klik.

#### ADR-005: Multi-tenancy shared schema dengan `tenant_id` + Row Level Security

**Status**
Proposed

**Context**
Target produk adalah banyak seller. Opsi: database per tenant, schema per tenant, atau shared schema dengan `tenant_id`. Kebocoran data antar seller (pesanan, PII pembeli, token toko) adalah risiko bisnis terbesar setelah oversell.

**Decision**
Shared schema, `tenant_id` di setiap tabel domain, RLS di PostgreSQL dengan `SET LOCAL app.tenant_id` per transaksi, ditambah pemeriksaan membership di DAL aplikasi. Worker dan webhook menentukan tenant dari `channel_accounts`. Kolom `tenant_id` dan RLS dipasang sejak Fase 1 walaupun baru satu tenant.

**Consequences**
Lebih mudah: satu migrasi untuk semua tenant, query lintas tenant untuk operasi internal (dengan role khusus), biaya rendah. Lebih sulit: setiap koneksi wajib menyetel tenant (lupa = query kosong, bukan bocor, karena RLS default deny); indeks harus diawali `tenant_id`; tenant sangat besar bisa mengganggu tetangga (mitigasi: fairness antrean, dan opsi memindahkan tenant besar ke database sendiri nanti, yang lebih murah bila `tenant_id` sudah ada di mana-mana).
