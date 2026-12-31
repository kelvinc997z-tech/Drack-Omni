# Satu Hari

Worker mandiri untuk wedding.drack.online. Jalankan npm ci dan npm run dev dari direktori wedding. Buka /admin. Masukkan kunci admin acak yang diberikan secara terpisah. Sesi berlaku 24 jam. Untuk mengganti kunci, buat token acak 32 byte, simpan hanya SHA-256 hex dari token di admin-hash.js atau secret ADMIN_HASH. Jangan commit token asli.

Workflow deploy-wedding.yml menggunakan CLOUDFLARE_API_TOKEN dan CLOUDFLARE_ACCOUNT_ID dari Actions pada main. Worker membutuhkan akses Workers Scripts, custom domain di zona drack.online dan Durable Objects SQLite. Tidak menggunakan database Drack Omni. Data lokal Wrangler dan data Cloudflare terpisah.

Buat tamu lalu salin tautan khusus. Siapa pun yang menerima tautan itu bisa merespons atas nama tamu tersebut. Hapus entri tamu untuk mencabut tautannya. Pemilihan acara mengatur tampilan, bukan kerahasiaan antaracara. Satu RSVP dan ucapan terakhir per tautan. Foto dan ucapan perlu persetujuan. Album prewedding menggantikan galeri contoh. Siaran memakai URL HTTPS eksternal.

Periksa tanggal ramah tamah, informasi rekening, alamat, QR dan tautan sebelum membagikan. Ubah tanggal tertulis pada setiap bagian secara terpisah dari hitung mundur. Periksa pratinjau untuk teks panjang pada desain berukuran tetap.

Uji regresi lokal saat Wrangler berjalan di port 8787 dengan WEDDING_KEY_FILE=/path/ke/berkas-kunci node test-local.mjs. Pengujian membuat dan mencabut tautan uji untuk tiap pilihan acara. Pratinjau admin tidak mengirim RSVP, ucapan, atau foto.

## Paper Atelier

Di /admin#theme pilih Paper Atelier lalu Simpan tema. Tema Premiere tetap aktif hingga pilihan disimpan. Enam palet dan mode tanpa foto dapat diuji di pratinjau tanpa mengubah undangan tamu. Nama, acara, kisah, foto, ucapan dan hadiah bisa diubah melalui Teks & foto. Lihat undangan dari dashboard untuk membuka tema yang tersimpan.

Tanggal kalender akad menggunakan hitung mundur. Atur waktu ramah tamah terpisah di Tema & fitur. Waktu mengikuti WIB dan kalender diunduh sebagai .ics. Batas orang per RSVP berlaku pada Paper Atelier. Angka pada daftar menunjukkan jumlah orang yang tercatat di tiap tautan. Audio opsional menerima MP3 milik pengguna hingga 8 MB dan baru diputar setelah sampul dibuka.

Ilustrasi kebun dibuat dari SVG. Font Pinyon Script dan Newsreader dimuat dari public/fonts, bersama lisensi OFL masing-masing.

## Embun Pagi

Pilih Embun Pagi di /admin#theme. Pratinjau berubah saat tema dipilih. Simpan tema untuk menerapkannya pada tautan tamu. Tema ini menggunakan ilustrasi lanskap cat air dengan palet tetap, Kaushan Script untuk nama dan judul, serta Quicksand untuk teks lainnya. Font dan lisensi OFL ada di public/fonts.

Tanggal sampul mengikuti waktu acara yang tersedia untuk tamu. Jika waktu ramah tamah belum diatur, undangan khusus ramah tamah memakai teks tanggal dari editor. Formulir RSVP dapat menyimpan nomor WhatsApp opsional dan ucapan bersama konfirmasi. Nomor hanya ditampilkan pada daftar tamu admin. Ucapan baru menunggu moderasi.

## Editor visual

Buka /admin#studio. Pilih tema lalu Sampul atau Isi undangan. Memilih tema di editor tidak mengaktifkannya untuk tamu. Pilih elemen langsung di kanvas atau dari daftar Lapisan. Seret untuk memindahkan, tarik titik sudut untuk mengubah ukuran. Di ponsel, pilih dulu lalu geser. Gunakan tombol panah untuk menggeser satu piksel atau Shift dan panah untuk sepuluh piksel. Urungkan dengan Ctrl/Cmd+Z dan ulangi dengan Ctrl/Cmd+Shift+Z selama sesi penyuntingan.

Tambah teks dan foto menempatkan lapisan baru di bagian yang sedang dilihat. Lapisan tambahan, dekorasi, dan format tersimpan per tema. Nama, foto sumber, tautan, dan teks acara dipakai bersama. Gambar PNG dan WebP yang diunggah admin dikonversi ke WebP dengan transparansi. Simpan untuk menerapkan perubahan. Gunakan /admin#editor untuk daftar semua kolom dan pengaturan waktu, /admin#theme untuk memilih tema aktif, serta Foto tamu dan Buku tamu untuk moderasi.

Premiere menampilkan inisial pasangan dan efek suara saat tombol pembuka ditekan. Tamu dapat melewati atau memutar ulang intro. Jika perangkat mengurangi animasi, undangan langsung terbuka. Di Tema & fitur, intro dan efek suaranya dapat dinonaktifkan terpisah dari MP3 latar.

### Vektor

Di Editor visual, pilih ilustrasi di kanvas atau entri Vektor dari daftar Lapisan. Pilih Objek vektor, lalu Bagian objek untuk rincian seperti kelopak bunga. Ketuk lagi pada bagian yang sama untuk masuk satu tingkat. Saat digeser, objek yang sudah dipilih ikut berpindah. Warna isi, garis, ketebalan, rotasi, skala, posisi, opasitas, pencerminan dan visibilitas berlaku untuk pilihan saat ini. Pulihkan tampilan dengan tombol panah melingkar.

Pilih jalur lalu buka Edit titik & kurva. Geser titik bulat untuk mengubah bentuk dan kotak untuk mengubah lengkungan. Pulihkan titik untuk kembali ke geometri awal. Tombol Bentuk menambahkan hati, bintang, daun, lingkaran, persegi atau garis. Nama, foto, teks acara dan pilihan tema tetap dikelola seperti sebelumnya.

Mode ini mengedit SVG bawaan undangan dan bentuk yang ditambahkan. Foto, ilustrasi bitmap dan latar cat air Embun Pagi tetap satu gambar. Jika sebuah ilustrasi telah diganti dengan foto, pulihkan ilustrasi untuk mengedit komponennya.
