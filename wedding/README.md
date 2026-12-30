# Satu Hari

Worker mandiri untuk wedding.drack.online. Jalankan npm ci dan npm run dev dari direktori wedding. Buka /admin. Masukkan kunci admin acak yang diberikan secara terpisah. Sesi berlaku 24 jam. Untuk mengganti kunci, buat token acak 32 byte, simpan hanya SHA-256 hex dari token di admin-hash.js atau secret ADMIN_HASH. Jangan commit token asli.

Workflow deploy-wedding.yml menggunakan CLOUDFLARE_API_TOKEN dan CLOUDFLARE_ACCOUNT_ID dari Actions pada main. Worker membutuhkan akses Workers Scripts, custom domain di zona drack.online dan Durable Objects SQLite. Tidak menggunakan database Drack Omni. Data lokal Wrangler dan data Cloudflare terpisah.

Buat tamu lalu salin tautan khusus. Siapa pun yang menerima tautan itu bisa merespons atas nama tamu tersebut. Hapus entri tamu untuk mencabut tautannya. Pemilihan acara mengatur tampilan, bukan kerahasiaan antaracara. Satu RSVP dan ucapan terakhir per tautan. Foto dan ucapan perlu persetujuan. Album prewedding menggantikan galeri contoh. Siaran memakai URL HTTPS eksternal.

Periksa tanggal ramah tamah, informasi rekening, alamat, QR dan tautan sebelum membagikan. Ubah tanggal tertulis pada setiap bagian secara terpisah dari hitung mundur. Periksa pratinjau untuk teks panjang pada desain berukuran tetap.

Uji regresi lokal saat Wrangler berjalan di port 8787 dengan WEDDING_KEY_FILE=/path/ke/berkas-kunci node test-local.mjs. Pengujian membuat dan mencabut tautan uji untuk tiap pilihan acara. Pratinjau admin tidak mengirim RSVP, ucapan, atau foto.
