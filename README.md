# Drack Omni (Android)

Aplikasi Android **Drack Omni**, ERP omnichannel untuk seller Shopee, TikTok Shop dan Tokopedia. Native Kotlin + Jetpack Compose (Material 3), dibangun dan di-sync dengan Google AI Studio.

Aplikasi berisi data demo bawaan, jadi langsung bisa dicoba tanpa server.

## Isi repo

| Folder | Isi |
| --- | --- |
| `/` (root) | Aplikasi Android, di-sync dengan Google AI Studio |
| [`web/`](web/) | Website Drack Omni (Next.js 16): landing page, login, dashboard, pesanan, stok, laporan. Lihat [web/README.md](web/README.md) |
| `.claude/` | Skill & agent untuk Claude Code |

## Fitur

- **Login** (akun demo `demo@drack.site` / `demo12345`).
- **Dashboard**: antrean kerja (perlu diproses, siap kirim, belum bayar), omzet hari ini & 30 hari, laba kotor, rata-rata pesanan, grafik omzet harian per channel, stok menipis.
- **Pesanan**: semua toko dalam satu daftar, filter per status, pilih beberapa pesanan lalu *Atur pengiriman*, *Sudah diserahkan ke kurir*, *Tandai selesai* atau *Batalkan*. *Tarik pesanan* mensimulasikan pesanan baru dari marketplace.
- **Stok & gudang**: stok fisik / dipesan / tersedia per gudang, penyesuaian stok (barang masuk, keluar, stock opname).
- **Produk & listing**: master SKU, harga per marketplace, margin, peringatan listing yang belum di-mapping ke SKU.
- **Lainnya**: laporan per toko, buffer stok (%), buka versi web, reset data demo, keluar.
- Tema terang/gelap mengikuti sistem.

### Aturan stok

Sama seperti versi web Drack Omni:

- Pesanan dibayar → stok **dipesan** (reserved) naik.
- Diserahkan ke kurir → stok **fisik** turun, reservasi dilepas.
- Dibatalkan sebelum dikirim → reservasi dilepas.
- Stok yang ditampilkan di setiap listing = (fisik − dipesan) × buffer %, disinkronkan otomatis setelah setiap perubahan.

## Versi web

Menu **Lainnya → Buka versi web** membuka `https://drack.online` di dalam aplikasi (WebView, dengan cetak label lewat dialog cetak Android dan export CSV ke folder Download). Website (folder `web/`) di-deploy ke Cloudflare Workers + D1, lihat `web/docs/deploy-cloudflare.md`; versi cPanel tetap tersedia lewat `web/docs/deploy-cpanel.md`. Website harus sudah online. Ganti alamatnya di `base_url` pada `app/src/main/res/values/strings.xml`.

## Struktur kode

```
app/src/main/java/com/example/
  MainActivity.kt          → membuka AppRoot
  data/                    → model, data demo (Seed), logika ERP & stok (ErpStore)
  ui/AppRoot.kt            → login + navigasi bawah
  ui/screens/              → Dashboard, Pesanan, Stok, Produk, Lainnya, Login
  ui/components/           → badge channel/status, kartu, format Rupiah
  ui/web/WebAppScreen.kt   → versi web di dalam aplikasi
  ui/theme/                → warna Drack Omni (DrackColors.kt), tema, font
```

`ui/DrackOmniScreen.kt` dan `ui/DrackOmniViewModel.kt` adalah layar awal buatan AI Studio; tidak dipakai lagi, tapi dibiarkan supaya sync AI Studio tidak rusak.

## Build

- Application ID: `com.aistudio.drackomni.vqxkpm`, namespace `com.example`
- Compile/target SDK 36, minSdk 24
- Gradle 9.3.1, Android Gradle Plugin 9.1.1

```bash
gradle assembleDebug
```
