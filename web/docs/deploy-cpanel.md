# Deploy Drack Omni ke cPanel (drack.online)

Panduan ini menjalankan website Drack Omni di hosting cPanel lewat menu **Setup Node.js App** (Phusion Passenger). Website di-build di GitHub Actions menjadi server Node mandiri (`server.js`), lalu di-upload ke cPanel. Server tidak perlu menjalankan `npm install` atau `next build`, yang biasanya gagal di hosting shared karena batas RAM.

Hasil akhirnya:

| Alamat | Isi |
| --- | --- |
| `https://drack.online/` | Landing page |
| `https://drack.online/login` | Login |
| `https://drack.online/dashboard` | Dashboard (perlu login) |

## Syarat

- cPanel dengan menu **Setup Node.js App**, Node.js **20.9 atau lebih baru** (pilih 22 kalau ada).
- Akses FTP (FTPS) ke akun cPanel.
- Domain `drack.online` sudah mengarah ke hosting dan SSL aktif (**SSL/TLS Status → Run AutoSSL**).

## 1. Buat folder

Di **File Manager**, buat dua folder di home (di luar `public_html`):

```
/home/USERNAME/drack-omni-app    ← kode aplikasi (diisi otomatis oleh GitHub Actions)
/home/USERNAME/drack-data        ← data toko & akun (JANGAN dihapus, backup rutin)
```

## 2. Buat Node.js App

**Setup Node.js App → Create Application**:

| Isian | Nilai |
| --- | --- |
| Node.js version | 22.x (minimal 20.9) |
| Application mode | Production |
| Application root | `drack-omni-app` |
| Application URL | `drack.online` |
| Application startup file | `server.js` |

Tambahkan **Environment variables**:

| Nama | Nilai |
| --- | --- |
| `NODE_ENV` | `production` |
| `AUTH_SECRET` | string acak minimal 32 karakter (buat dengan password manager, atau jalankan `openssl rand -base64 48` di Terminal cPanel) |
| `ADMIN_EMAIL` | email login Owner |
| `ADMIN_PASSWORD` | password login, minimal 10 karakter |
| `APP_URL` | `https://drack.online` |
| `ERP_DATA_FILE` | `/home/USERNAME/drack-data/db.json` |
| `USERS_FILE` | `/home/USERNAME/drack-data/users.json` |
| `CRON_SECRET` | string acak lain (untuk sinkron otomatis, langkah 5) |

Ganti `USERNAME` dengan username cPanel. Klik **Create**. Jangan klik "Run NPM Install"; paketnya sudah lengkap.

## 3. Hubungkan GitHub Actions (deploy otomatis)

Di GitHub, repo **Drack-Omni → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Isi |
| --- | --- |
| `FTP_SERVER` | host FTP, mis. `ftp.drack.online` |
| `FTP_USERNAME` | user FTP cPanel |
| `FTP_PASSWORD` | password FTP |
| `FTP_SERVER_DIR` | `/drack-omni-app/` (relatif terhadap folder awal akun FTP; akhiri dengan `/`) |

Setiap push ke `main` yang mengubah `web/`, workflow **"Web – build & deploy to cPanel"** akan:
1. menjalankan test,
2. mem-build paket cPanel,
3. meng-upload paket ke `drack-omni-app` lewat FTPS,
4. me-restart aplikasi (lewat file `tmp/restart.txt`).

Jalankan pertama kali lewat tab **Actions → Web – build & deploy to cPanel → Run workflow**.

Tanpa secret FTP, workflow tetap mem-build paket dan menyimpannya sebagai **artifact** `drack-omni-web-cpanel`. Unduh dari halaman workflow, ekstrak, lalu upload isinya manual ke `drack-omni-app` lewat File Manager.

## 4. Cek

Buka `https://drack.online` → landing page. Klik **Masuk**, login dengan `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

Kalau muncul error 503/500: buka **Setup Node.js App → aplikasi → Restart**, lalu cek log `drack-omni-app/stderr.log` (atau log Passenger di cPanel).

## 5. Sinkron otomatis (cron)

**Cron Jobs → Add New Cron Job**, setiap 5 menit:

```
*/5 * * * * curl -s -H "Authorization: Bearer ISI_CRON_SECRET" https://drack.online/api/cron/sync > /dev/null
```

Ini menarik pesanan dan menyinkronkan stok. Di mode demo, setiap panggilan membuat pesanan contoh baru; aktifkan cron setelah memakai mode live (`MARKETPLACE_MODE=live` + kredensial partner Shopee/TikTok).

## 6. Backup

Data toko dan akun ada di `/home/USERNAME/drack-data/`. Aktifkan backup cPanel, atau tambahkan cron harian:

```
0 2 * * * cp /home/USERNAME/drack-data/db.json /home/USERNAME/drack-data/db-$(date +\%F).json
```

## Catatan

- Passenger bisa menjalankan beberapa proses untuk satu aplikasi. Penyimpanan data Drack Omni membaca ulang file saat berubah dan mengunci file saat menulis, jadi aman untuk beberapa proses di satu server. Untuk toko besar atau banyak pengguna, pindah ke PostgreSQL/MySQL (lihat `docs/architecture.md`).
- File upload FTP tidak menghapus folder `drack-data`, karena folder itu berada di luar `drack-omni-app`.
