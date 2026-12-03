/*
 * Landing page copy, Indonesian (/) and English (/en). One typed dictionary per language so the
 * two pages always have the same sections. Highlighted heading words are { pre, hl, post }.
 */
export type Lang = "id" | "en";
type Title = { pre: string; hl: string; post: string };
type Item = { title: string; body: string };

export type LandingCopy = {
  meta: { title: string; description: string; ogAlt: string };
  nav: { features: string; how: string; faq: string; signIn: string; signUp: string; skip: string; pageNav: string; footerNav: string; langLabel: string };
  hero: { line1: string; pixel: string; lead: string; primary: string; secondary: string; haveAccount: string };
  map: { title: string; caption: string };
  intro: string;
  advantages: [Item, Item, Item, Item];
  productsLabel: string;
  products: { eyebrow: string; title: Title; body: string; points: string[]; alt: string; cards: [Card, Card] }[];
  shotCaption: string;
  how: { eyebrow: string; title: Title; lead: string };
  board: {
    header: string;
    inLabel: string;
    outLabel: string;
    rev: string;
    inputs: [string, string, string, string];
    inputDisplays: [string, string, string, string];
    outputs: [string, string, string];
    outputDisplays: [string, string, string];
    chipRole: string;
    chipBody: string;
    readout: string[];
  };
  features: { eyebrow: string; title: Title; lead: string; tabsLabel: string; items: Item[]; groups: { label: string; lead: string; items: number[] }[] };
  roles: { eyebrow: string; title: Title; lead: string; items: { role: string; does: string; sees: string }[] };
  steps: { eyebrow: string; title: Title; lead: string; stepLabel: string; items: Item[] };
  faq: { eyebrow: string; title: Title; items: { q: string; a: string }[] };
  cta: { title: Title; lead: string; primary: string; contact: string; haveAccount: string };
  footer: { tagline: string; privacy: string; terms: string };
};
type Card = { label: string; value: string; note: string };

const id: LandingCopy = {
  meta: {
    title: "Drack Omni: satu back office untuk Shopee, TikTok Shop & Tokopedia",
    description:
      "Pesanan, stok multi-gudang, packing, kasir, dan laporan laba dari Shopee, TikTok Shop, dan Tokopedia dalam satu back office. Stok dihitung dari gudang yang sama dan dikirim ke setiap listing.",
    ogAlt: "Dashboard Drack Omni dalam mode demo",
  },
  nav: { features: "Fitur", how: "Cara kerja", faq: "FAQ", signIn: "Masuk", signUp: "Daftar", skip: "Lewati ke konten", pageNav: "Navigasi halaman", footerNav: "Tautan footer", langLabel: "Bahasa" },
  hero: {
    line1: "Tiga marketplace,",
    pixel: "satu back office.",
    lead: "Drack Omni menarik pesanan Shopee, TikTok Shop, dan Tokopedia ke satu antrean, menghitung stok dari gudang yang sama, lalu mengirim angka terbaru ke setiap listing. Packing, kasir, dan laporan laba ada di tempat yang sama.",
    primary: "Daftar sekarang",
    haveAccount: "Sudah punya akun? Masuk",
    secondary: "Lihat semua fitur",
  },
  map: { title: "Untuk seller di seluruh Indonesia", caption: "Pesanan dari kota mana pun, diproses dari gudang Anda" },
  intro: "ERP omnichannel untuk seller marketplace: pesanan, stok, gudang, dan laba di satu tempat.",
  advantages: [
    { title: "Pesanan", body: "Semua toko dalam satu antrean, diproses sekaligus." },
    { title: "Stok", body: "Satu angka stok untuk setiap listing di setiap toko." },
    { title: "Gudang", body: "Rak, picking, scan packing, dan opname yang tercatat." },
    { title: "Laba", body: "Laba per toko dan per produk setelah semua biaya." },
  ],
  productsLabel: "Tampilan aplikasi",
  products: [
    {
      eyebrow: "Dashboard",
      title: { pre: "Pekerjaan hari ini, ", hl: "dalam satu layar", post: "." },
      body: "Omzet harian, pesanan yang perlu diproses, listing yang belum dipetakan, dan stok yang menipis. Angka berasal dari pesanan di Drack Omni, bukan input manual.",
      points: ["Antrian kerja dengan jumlah per status", "Omzet, laba kotor, dan pesanan 30 hari", "Produk terlaris dan stok menipis"],
      alt: "Dashboard Drack Omni dalam mode demo: grafik omzet harian 30 hari, antrian kerja, dan angka omzet, laba kotor dan pesanan.",
      cards: [
        { label: "Perlu diproses", value: "6", note: "Pesanan, data demo" },
        { label: "Omzet 30 hari", value: "Rp 55.020.000", note: "Data demo" },
      ],
    },
    {
      eyebrow: "Stok & gudang",
      title: { pre: "Stok yang ", hl: "tetap benar", post: " di setiap listing." },
      body: "Tersedia = fisik dikurangi dipesan, dijumlah dari semua gudang. Setiap pesanan dibayar, dikirim, atau dibatalkan, angka barunya dikirim ke semua listing yang terhubung.",
      points: ["Stok per gudang dan lokasi rak", "Buffer persen untuk pesanan yang masuk bersamaan", "Transfer, penyesuaian, dan opname masuk log mutasi"],
      alt: "Halaman Stok & Gudang dalam mode demo: total unit, nilai persediaan, dan tabel stok per SKU per gudang.",
      cards: [
        { label: "Total unit", value: "1.081", note: "Di semua gudang, data demo" },
        { label: "Nilai persediaan", value: "Rp 58.540.000", note: "HPP, data demo" },
      ],
    },
    {
      eyebrow: "Keuangan",
      title: { pre: "Laba per toko, ", hl: "bukan cuma omzet", post: "." },
      body: "Laba rugi memotong HPP, biaya marketplace, selisih pencairan, refund retur, dan pengeluaran. Owner melihat toko mana yang benar-benar menghasilkan.",
      points: ["Laba rugi per toko dan per bulan", "Pencairan dicocokkan dengan perhitungan per pesanan", "Export CSV untuk Excel atau Google Sheets"],
      alt: "Halaman Laba rugi dalam mode demo: omzet, laba kotor, pengeluaran dan laba bersih, grafik per bulan, dan tabel per toko.",
      cards: [
        { label: "Laba bersih", value: "Rp 3.660.604", note: "Periode demo" },
        { label: "Margin", value: "6,7%", note: "Data demo" },
      ],
    },
  ],
  shotCaption: "Tangkapan layar dalam mode demo, angka dari data contoh.",
  how: {
    eyebrow: "Cara kerja",
    title: { pre: "Satu papan, ", hl: "semua kanal", post: "." },
    lead: "Pesanan masuk dari setiap kanal, diproses di satu tempat, lalu keluar sebagai stok yang benar, label pengiriman, dan laporan laba.",
  },
  board: {
    header: "DRACK OMNI · DO-1 · BACK OFFICE BOARD",
    inLabel: "IN · KANAL PENJUALAN",
    outLabel: "OUT · OPERASI",
    rev: "REV 2026.11 · ID",
    inputs: ["Shopee", "TikTok Shop", "Tokopedia", "Manual & kasir"],
    inputDisplays: ["OPEN PLATFORM", "PARTNER API", "VIA TIKTOK SHOP", "WA · IG · POS"],
    outputs: ["Gudang & stok", "Label & resi", "Laporan laba"],
    outputDisplays: ["STOK TERSEDIA", "SIAP KIRIM", "LABA PER TOKO"],
    chipRole: "Back office omnichannel",
    chipBody: "Satu sumber angka untuk pesanan dan stok. Yang masuk dari setiap kanal diproses di sini, lalu keluar sebagai stok yang benar, label, dan laporan.",
    readout: ["PESANAN MASUK", "STOK DISINKRONKAN", "LABEL DICETAK", "DISERAHKAN KE KURIR", "LABA DIHITUNG"],
  },
  features: {
    eyebrow: "Fitur",
    title: { pre: "Semua yang dikerjakan ", hl: "tim seller", post: " setiap hari." },
    lead: "Setiap modul memakai data yang sama, jadi angka stok, pesanan, dan laporan tidak perlu disalin antar file.",
    items: [
      { title: "Pesanan multi-toko", body: "Shopee, TikTok Shop, Tokopedia, dan pesanan manual dalam satu daftar; aksi massal." },
      { title: "Label, picking list, packing", body: "Label dan invoice A4/A5, picking per rak, wave picking, scan packing." },
      { title: "Retur", body: "Terima di gudang, barang layak jual kembali ke stok, refund tercatat." },
      { title: "Multi-gudang dan opname", body: "Stok per gudang dan rak, transfer, penyesuaian, opname dengan scan." },
      { title: "Pembelian dan pemasok", body: "Purchase order, saran restock, daftar harga per pemasok, kirim PO lewat WhatsApp atau email, hutang dan pembayaran." },
      { title: "Master SKU dan mapping", body: "Varian, bundle, satu SKU untuk banyak listing, buffer stok." },
      { title: "Sinkron stok otomatis", body: "Angka baru dikirim ke listing setelah setiap perubahan; bisa dimatikan per toko." },
      { title: "Kasir (POS)", body: "Tunai, QRIS, transfer, kartu; struk 58 atau 80 mm; stok outlet terpotong." },
      { title: "Laporan dan keuangan", body: "Laba per toko dan produk, pencairan, pengeluaran, hutang pemasok, laba rugi bulanan." },
      { title: "Peran pengguna", body: "Owner, Admin, Gudang, dan CS dengan menu dan izin masing-masing." },
      { title: "Export CSV", body: "Laporan penjualan, laba rugi, dan pencairan ke CSV." },
      { title: "API resmi marketplace", body: "Seller menghubungkan tokonya sendiri; tanpa password seller center." },
      { title: "AI Agent", body: "Mengusulkan proses pesanan, pasangan SKU, ramalan stok, ringkasan penjualan, dan judul listing. Tidak ada yang dijalankan tanpa persetujuan Anda." },
      { title: "Absensi dan gaji tim", body: "Absen di aplikasi atau lewat kiosk PIN di tablet gudang, rekap bulanan, kasbon, slip gaji." },
      { title: "Persetujuan PO", body: "PO di atas nominal yang Anda tentukan menunggu persetujuan Owner sebelum dipesan ke pemasok." },
      { title: "Satuan beli dan jual", body: "Beli per karton, lusin, atau kodi, jual per pcs. Stok dan HPP otomatis dihitung per pcs." },
      { title: "Batch dan kedaluwarsa", body: "Stok per batch, yang paling cepat kedaluwarsa dikirim duluan, peringatan 30/60/90 hari, batch kedaluwarsa tidak dijual." },
      { title: "Biaya tambahan pembelian", body: "Ongkir pemasok dan bea masuk dibagi ke HPP per SKU menurut nilai, jumlah, atau berat." },
      { title: "Stok minimum dan maksimum", body: "Batas per SKU per gudang. Saran beli menghitung minimal order pemasok dan satuan belinya." },
      { title: "Dropship", body: "Pesanan dikirim langsung oleh pemasok: stok sendiri tidak terpotong, PO dropship dibuat, resi dicatat per pesanan." },
      { title: "Produksi", body: "Rakit produk jadi dari bahan baku. HPP dihitung dari bahan ditambah biaya kerja atau kemasan." },
      { title: "Barcode dan label", body: "EAN-13, UPC, Code128; label A4 atau thermal 58/80 mm; scan untuk packing, opname, dan terima barang." },
      { title: "Data pelanggan", body: "Riwayat beli lintas kanal, total belanja, segmen pelanggan baru, berulang, dan tidak aktif." },
      { title: "Voucher dan poin", body: "Kode voucher, promo beli X dapat Y, dan poin member untuk kasir dan pesanan manual." },
      { title: "Harga reseller dan grosir", body: "Daftar harga per kelompok pelanggan, termasuk harga bertingkat per jumlah." },
      { title: "Penawaran, faktur, piutang", body: "Penawaran jadi pesanan, faktur penuh atau sebagian, pembayaran bertahap, dan daftar piutang jatuh tempo." },
      { title: "Servis dan garansi", body: "Tiket servis dari terima barang sampai dikembalikan; suku cadang memotong stok, biaya jasa ditagih." },
      { title: "PPN dan rekap pajak", body: "Untuk seller PKP: PPN di faktur dan struk, rekap PPN keluaran dan masukan ke CSV." },
    ],
    tabsLabel: "Kategori fitur",
    groups: [
      { label: "Pesanan & pengiriman", lead: "Dari pesanan masuk sampai paket diserahkan ke kurir.", items: [0, 1, 2, 19, 11] },
      { label: "Stok & gudang", lead: "Satu angka stok untuk semua toko, per gudang, rak, dan batch.", items: [3, 5, 6, 16, 21] },
      { label: "Pembelian & produksi", lead: "Barang masuk dengan harga dan biaya yang benar.", items: [4, 14, 15, 17, 18, 20] },
      { label: "Penjualan & pelanggan", lead: "Penjualan langsung ke pembeli, reseller, dan pelanggan servis.", items: [22, 23, 24, 25, 26] },
      { label: "Kasir & keuangan", lead: "Penjualan offline dan laporan laba memakai data yang sama.", items: [7, 8, 27, 10] },
      { label: "Tim & AI", lead: "Siapa mengerjakan apa, dan bantuan AI yang menunggu persetujuan Anda.", items: [12, 13, 9] },
    ],
  },
  roles: {
    eyebrow: "Untuk siapa",
    title: { pre: "Satu aplikasi, ", hl: "empat pekerjaan", post: "." },
    lead: "Setiap anggota tim membuka aplikasi yang sama, dengan menu sesuai perannya.",
    items: [
      { role: "Owner", does: "Melihat laba per toko, mencocokkan pencairan, menyetujui PO, menjalankan gaji tim.", sees: "Semua menu" },
      { role: "Admin", does: "Memproses pesanan, menghubungkan toko, mengatur katalog dan stok.", sees: "Semua kecuali kelola pengguna" },
      { role: "Gudang", does: "Picking, scan packing, opname, menerima retur dan barang masuk, absen di kiosk.", sees: "Pesanan, stok, packing, retur" },
      { role: "CS", does: "Menjawab pembeli dengan status pesanan, mencatat retur, melayani kasir.", sees: "Pesanan, retur, stok, kasir" },
    ],
  },
  steps: {
    eyebrow: "Cara mulai",
    title: { pre: "Dari toko terhubung ", hl: "sampai paket dikirim", post: "." },
    lead: "Tiga langkah pertama cukup sekali. Setelah itu yang tersisa adalah pekerjaan harian.",
    stepLabel: "Langkah",
    items: [
      { title: "Sambungkan toko", body: "Masuk ke seller center lewat halaman otorisasi resmi marketplace dan izinkan akses pesanan dan stok." },
      { title: "Petakan listing ke SKU", body: "Hubungkan setiap listing ke satu SKU. Listing yang belum dipetakan ditandai dan tidak ikut sinkron." },
      { title: "Atur stok dan buffer", body: "Isi stok awal per gudang dan rak, lalu tentukan persen stok yang dikirim ke marketplace." },
      { title: "Proses pesanan harian", body: "Tarik pesanan, atur pengiriman, cetak label dan picking list. Yang tersisa setiap hari hanya langkah ini." },
    ],
  },
  faq: {
    eyebrow: "FAQ",
    title: { pre: "Sebelum ", hl: "mulai", post: "" },
    items: [
      {
        q: "Marketplace apa saja yang didukung?",
        a: "Shopee, TikTok Shop, dan Tokopedia. Shopee terhubung lewat Shopee Open Platform; TikTok Shop dan Tokopedia lewat TikTok Shop Partner Center, karena toko Tokopedia sekarang dikelola lewat sistem TikTok Shop. Pesanan dari WhatsApp, Instagram, atau toko fisik dicatat sebagai pesanan manual atau lewat kasir.",
      },
      { q: "Apakah saya harus memberikan password seller center?", a: "Tidak. Anda menghubungkan toko sendiri di halaman otorisasi milik marketplace, lalu marketplace memberi Drack Omni akses lewat API resmi." },
      {
        q: "Kapan stok di marketplace berubah?",
        a: "Setiap kali ada pesanan dibayar, dikirim, atau dibatalkan, dan setiap kali stok gudang disesuaikan. Drack Omni menghitung ulang stok tersedia dan mengirimnya ke semua listing yang terhubung. Sinkron otomatis bisa dimatikan per toko.",
      },
      {
        q: "Apa gunanya buffer stok?",
        a: "Buffer menyisakan sebagian stok agar tidak terjual dobel saat beberapa pesanan masuk hampir bersamaan. Dengan buffer 90%, stok tersedia 34 dikirim sebagai 30 ke setiap listing. Kalau tidak butuh cadangan, atur ke 100%.",
      },
      { q: "Apakah bisa dipakai untuk toko fisik?", a: "Bisa. Kasir (POS) memakai stok gudang atau outlet yang sama, mendukung tunai, QRIS, transfer, dan kartu, dan mencetak struk 58 atau 80 mm." },
      { q: "Bisakah setiap anggota tim punya akses berbeda?", a: "Bisa. Ada empat peran: Owner, Admin, Gudang, dan CS. Gudang tidak melihat keuangan, CS tidak bisa mengubah stok." },
      {
        q: "Apa yang dikerjakan AI Agent?",
        a: "AI membaca antrean pesanan dan stok, lalu mengusulkan langkah per pesanan: konfirmasi bayar, atur pengiriman, serahkan ke kurir, atau tahan, lengkap dengan alasannya. Anda memilih mana yang dijalankan. AI tidak bisa membatalkan pesanan atau mengubah harga, dan nama, telepon, serta alamat pembeli tidak dikirim ke AI.",
      },
      { q: "Bisakah absensi dan gaji tim gudang dicatat di sini?", a: "Bisa. Tim absen di aplikasi atau lewat kiosk PIN di tablet gudang. Rekap bulanan menghitung hadir, telat, dan lembur, lalu gaji dihitung, disetujui Owner, dan slipnya bisa dicetak. Potongan PPh21 dan BPJS diisi manual." },
      { q: "Bagaimana cara mulai memakai Drack Omni?", a: "Klik Daftar, masukkan email, lalu masukkan kode 6 digit yang kami kirim ke email itu. Setelah membuat password dan nama bisnis, dashboard bisnis Anda langsung siap. Data setiap bisnis terpisah." },
      { q: "Bisakah data dibawa keluar?", a: "Bisa. Laporan penjualan per toko dan per produk, laba rugi, dan pencairan bisa diekspor ke CSV." },
    ],
  },
  cta: {
    title: { pre: "Antrean pesanan hari ini ", hl: "sudah menunggu", post: "." },
    lead: "Daftar dengan email dalam beberapa menit, atau masuk kalau sudah punya akun.",
    primary: "Daftar sekarang",
    haveAccount: "Sudah punya akun? Masuk",
    contact: "Hubungi kami",
  },
  footer: { tagline: "ERP omnichannel untuk seller Shopee, TikTok Shop, dan Tokopedia.", privacy: "Kebijakan Privasi", terms: "Syarat Layanan" },
};

const en: LandingCopy = {
  meta: {
    title: "Drack Omni: one back office for Shopee, TikTok Shop & Tokopedia",
    description:
      "Orders, multi-warehouse stock, packing, point of sale and profit reports for Shopee, TikTok Shop and Tokopedia sellers in one back office. Stock is counted from the same warehouses and pushed to every listing.",
    ogAlt: "Drack Omni dashboard in demo mode",
  },
  nav: { features: "Features", how: "How it works", faq: "FAQ", signIn: "Sign in", signUp: "Sign up", skip: "Skip to content", pageNav: "Page navigation", footerNav: "Footer links", langLabel: "Language" },
  hero: {
    line1: "Three marketplaces,",
    pixel: "one back office.",
    lead: "Drack Omni pulls Shopee, TikTok Shop and Tokopedia orders into one queue, counts stock from the same warehouses, and pushes the latest number to every listing. Packing, point of sale and profit reports live in the same place.",
    primary: "Create an account",
    haveAccount: "Already have an account? Sign in",
    secondary: "See all features",
  },
  map: { title: "Built for sellers across Indonesia", caption: "Orders from any city, shipped from your own warehouse" },
  intro: "An omnichannel back office for marketplace sellers: orders, stock, warehouse and profit in one place.",
  advantages: [
    { title: "Orders", body: "Every store in one queue, processed in bulk." },
    { title: "Stock", body: "One stock number for every listing in every store." },
    { title: "Warehouse", body: "Bins, picking, scan packing and stock counts, all logged." },
    { title: "Profit", body: "Profit per store and per product, after every cost." },
  ],
  productsLabel: "The app",
  products: [
    {
      eyebrow: "Dashboard",
      title: { pre: "Today's work, ", hl: "on one screen", post: "." },
      body: "Daily revenue, orders waiting to be processed, unmapped listings and low stock. The numbers come from orders in Drack Omni, not from manual entry.",
      points: ["Work queue with counts per status", "Revenue, gross profit and orders over 30 days", "Best sellers and low stock"],
      alt: "Drack Omni dashboard in demo mode: 30-day daily revenue chart, work queue, and revenue, gross profit and order figures.",
      cards: [
        { label: "To process", value: "6", note: "Orders, demo data" },
        { label: "Revenue, 30 days", value: "Rp 55.020.000", note: "Demo data" },
      ],
    },
    {
      eyebrow: "Stock & warehouse",
      title: { pre: "Stock that ", hl: "stays right", post: " on every listing." },
      body: "Available = on hand minus reserved, summed across warehouses. Whenever an order is paid, shipped or cancelled, the new number goes to every linked listing.",
      points: ["Stock per warehouse and bin location", "A percentage buffer for orders that arrive at the same time", "Transfers, adjustments and counts go into the movement log"],
      alt: "Stock & Warehouse page in demo mode: total units, inventory value, and stock per SKU per warehouse.",
      cards: [
        { label: "Total units", value: "1.081", note: "All warehouses, demo data" },
        { label: "Inventory value", value: "Rp 58.540.000", note: "At cost, demo data" },
      ],
    },
    {
      eyebrow: "Finance",
      title: { pre: "Profit per store, ", hl: "not just revenue", post: "." },
      body: "The profit and loss statement takes off cost of goods, marketplace fees, payout differences, refunds and expenses. Owners see which store actually makes money.",
      points: ["Profit and loss per store and per month", "Payouts matched against each order's expected amount", "CSV export for Excel or Google Sheets"],
      alt: "Profit and loss page in demo mode: revenue, gross profit, expenses and net profit, a monthly chart, and a table per store.",
      cards: [
        { label: "Net profit", value: "Rp 3.660.604", note: "Demo period" },
        { label: "Margin", value: "6,7%", note: "Demo data" },
      ],
    },
  ],
  shotCaption: "Screenshot in demo mode, figures from sample data.",
  how: {
    eyebrow: "How it works",
    title: { pre: "One board, ", hl: "every channel", post: "." },
    lead: "Orders come in from every channel, get processed in one place, and leave as correct stock, shipping labels and profit reports.",
  },
  board: {
    header: "DRACK OMNI · DO-1 · BACK OFFICE BOARD",
    inLabel: "IN · SALES CHANNELS",
    outLabel: "OUT · OPERATIONS",
    rev: "REV 2026.11 · EN",
    inputs: ["Shopee", "TikTok Shop", "Tokopedia", "Manual & POS"],
    inputDisplays: ["OPEN PLATFORM", "PARTNER API", "VIA TIKTOK SHOP", "WA · IG · POS"],
    outputs: ["Warehouse & stock", "Labels & tracking", "Profit reports"],
    outputDisplays: ["STOCK AVAILABLE", "READY TO SHIP", "PROFIT BY STORE"],
    chipRole: "Omnichannel back office",
    chipBody: "One source of truth for orders and stock. Everything that comes in from a channel is processed here and goes out as correct stock, labels and reports.",
    readout: ["ORDER RECEIVED", "STOCK SYNCED", "LABEL PRINTED", "HANDED TO COURIER", "PROFIT CALCULATED"],
  },
  features: {
    eyebrow: "Features",
    title: { pre: "Everything a ", hl: "seller team", post: " does every day." },
    lead: "Every module works on the same data, so stock, orders and reports never have to be copied between files.",
    items: [
      { title: "Multi-store orders", body: "Shopee, TikTok Shop, Tokopedia and manual orders in one list, with bulk actions." },
      { title: "Labels, pick lists, packing", body: "Labels and A4/A5 invoices, pick lists by bin, wave picking, scan packing." },
      { title: "Returns", body: "Receive at the warehouse, put sellable items back in stock, record the refund." },
      { title: "Warehouses and counts", body: "Stock per warehouse and bin, transfers, adjustments, scan-based stock counts." },
      { title: "Purchasing and suppliers", body: "Purchase orders, restock suggestions, price lists per supplier, POs sent by WhatsApp or email, payables and payments." },
      { title: "Master SKUs and mapping", body: "Variants, bundles, one SKU for many listings, stock buffer." },
      { title: "Automatic stock sync", body: "New numbers go to listings after every change; can be turned off per store." },
      { title: "Point of sale", body: "Cash, QRIS, bank transfer, card; 58 or 80 mm receipts; outlet stock updated." },
      { title: "Reports and finance", body: "Profit per store and product, payouts, expenses, supplier payables, monthly profit and loss." },
      { title: "User roles", body: "Owner, Admin, Warehouse and CS, each with their own menus and permissions." },
      { title: "CSV export", body: "Sales reports, profit and loss, and payouts as CSV." },
      { title: "Official marketplace APIs", body: "Sellers connect their own stores; no seller center password needed." },
      { title: "AI Agent", body: "Suggests how to process orders, SKU matches, stock forecasts, sales summaries and listing titles. Nothing runs until you approve it." },
      { title: "Team attendance and pay", body: "Clock in from the app or a PIN kiosk on a warehouse tablet, monthly summaries, advances, payslips." },
      { title: "PO approvals", body: "Purchase orders above an amount you set wait for the Owner's approval before they are placed." },
      { title: "Purchase and sales units", body: "Buy by the carton, dozen or score, sell by the piece. Stock and cost are kept per piece." },
      { title: "Batches and expiry", body: "Stock per batch, earliest expiry ships first, 30/60/90-day alerts, expired batches are not sold." },
      { title: "Landed costs", body: "Supplier shipping and import duty are spread into each SKU's cost by value, quantity or weight." },
      { title: "Min and max stock", body: "Limits per SKU per warehouse. Reorder suggestions respect the supplier's minimum order and unit." },
      { title: "Dropshipping", body: "The supplier ships the order: your stock is untouched, a dropship PO is created, tracking is recorded per order." },
      { title: "Production", body: "Assemble finished goods from components. Cost is components plus labour or packaging." },
      { title: "Barcodes and labels", body: "EAN-13, UPC, Code128; A4 or 58/80 mm thermal labels; scan for packing, counts and receiving." },
      { title: "Customers", body: "Purchase history across channels, total spend, and new, repeat and lapsed segments." },
      { title: "Vouchers and points", body: "Voucher codes, buy-X-get-Y promotions and member points for the POS and manual orders." },
      { title: "Reseller and wholesale prices", body: "Price lists per customer group, including quantity tiers." },
      { title: "Quotes, invoices, receivables", body: "Quotes become orders, full or partial invoices, staged payments, and a list of receivables by due date." },
      { title: "Repairs and warranty", body: "Service tickets from intake to return; parts come out of stock and the service fee is invoiced." },
      { title: "VAT and tax summary", body: "For VAT-registered sellers: VAT on invoices and receipts, output and input VAT summary as CSV." },
    ],
    tabsLabel: "Feature categories",
    groups: [
      { label: "Orders & shipping", lead: "From the moment an order arrives until the parcel reaches the courier.", items: [0, 1, 2, 19, 11] },
      { label: "Stock & warehouse", lead: "One stock number for every store, per warehouse, bin and batch.", items: [3, 5, 6, 16, 21] },
      { label: "Purchasing & production", lead: "Goods come in at the right price and cost.", items: [4, 14, 15, 17, 18, 20] },
      { label: "Sales & customers", lead: "Direct sales to buyers, resellers and repair customers.", items: [22, 23, 24, 25, 26] },
      { label: "POS & finance", lead: "Offline sales and profit reports work on the same data.", items: [7, 8, 27, 10] },
      { label: "Team & AI", lead: "Who does what, and AI help that waits for your approval.", items: [12, 13, 9] },
    ],
  },
  roles: {
    eyebrow: "Who it's for",
    title: { pre: "One app, ", hl: "four jobs", post: "." },
    lead: "Everyone on the team opens the same app and sees the menus their role needs.",
    items: [
      { role: "Owner", does: "Checks profit per store, reconciles payouts, approves POs, runs team pay.", sees: "Every menu" },
      { role: "Admin", does: "Processes orders, connects stores, manages the catalog and stock.", sees: "All except user management" },
      { role: "Warehouse", does: "Picking, scan packing, stock counts, receiving returns and deliveries, clocking in at the kiosk.", sees: "Orders, stock, packing, returns" },
      { role: "CS", does: "Answers buyers with order status, logs returns, runs the till.", sees: "Orders, returns, stock, POS" },
    ],
  },
  steps: {
    eyebrow: "Getting started",
    title: { pre: "From connected store ", hl: "to shipped parcel", post: "." },
    lead: "The first three steps happen once. After that, only the daily work is left.",
    stepLabel: "Step",
    items: [
      { title: "Connect your stores", body: "Sign in to the seller center on the marketplace's official authorization page and allow access to orders and stock." },
      { title: "Map listings to SKUs", body: "Link each listing to one SKU. Unmapped listings are flagged and left out of the sync." },
      { title: "Set stock and buffer", body: "Enter opening stock per warehouse and bin, then choose what share of available stock goes to the marketplaces." },
      { title: "Process orders daily", body: "Pull orders, arrange shipping, print labels and pick lists. This is the only step left each day." },
    ],
  },
  faq: {
    eyebrow: "FAQ",
    title: { pre: "Before you ", hl: "start", post: "" },
    items: [
      {
        q: "Which marketplaces are supported?",
        a: "Shopee, TikTok Shop and Tokopedia. Shopee connects through the Shopee Open Platform; TikTok Shop and Tokopedia through the TikTok Shop Partner Center, since Tokopedia stores now run on TikTok Shop's system. Orders from WhatsApp, Instagram or a physical store are recorded as manual orders or through the point of sale.",
      },
      { q: "Do I have to share my seller center password?", a: "No. You connect each store yourself on the marketplace's own authorization page, and the marketplace gives Drack Omni access through its official API." },
      {
        q: "When does marketplace stock change?",
        a: "Whenever an order is paid, shipped or cancelled, and whenever warehouse stock is adjusted. Drack Omni recalculates available stock and sends it to every linked listing. Automatic sync can be turned off per store.",
      },
      {
        q: "What is the stock buffer for?",
        a: "The buffer holds back part of your stock so the same unit isn't sold twice when orders arrive at nearly the same time. With a 90% buffer, 34 available units are sent as 30 to each listing. If you don't need a reserve, set it to 100%.",
      },
      { q: "Can I use it for a physical store?", a: "Yes. The point of sale uses the same warehouse or outlet stock, accepts cash, QRIS, bank transfer and card, and prints 58 or 80 mm receipts." },
      { q: "Can team members have different access?", a: "Yes. There are four roles: Owner, Admin, Warehouse and CS. Warehouse staff don't see finance, and CS can't change stock." },
      {
        q: "What does the AI Agent do?",
        a: "The AI reads the order queue and stock, then suggests a step for each order: confirm payment, arrange shipment, hand to courier, or hold, with its reason. You choose which ones run. It cannot cancel orders or change prices, and buyer names, phone numbers and addresses are never sent to it.",
      },
      { q: "Can I track warehouse attendance and pay here?", a: "Yes. Staff clock in from the app or a PIN kiosk on a warehouse tablet. The monthly summary counts attendance, late arrivals and overtime; pay is calculated, approved by the Owner, and payslips can be printed. Income tax and BPJS deductions are entered manually." },
      { q: "How do I start using Drack Omni?", a: "Click Sign up, enter your email, then type the 6-digit code we send to it. After you set a password and your business name, your dashboard is ready. Each business has its own separate data." },
      { q: "Can I take my data out?", a: "Yes. Sales reports per store and per product, profit and loss, and payouts can be exported to CSV." },
    ],
  },
  cta: {
    title: { pre: "Today's order queue ", hl: "is waiting", post: "." },
    lead: "Sign up with your email in a few minutes, or sign in if you already have an account.",
    primary: "Create an account",
    haveAccount: "Already have an account? Sign in",
    contact: "Contact us",
  },
  footer: { tagline: "Omnichannel back office for Shopee, TikTok Shop and Tokopedia sellers.", privacy: "Privacy Policy", terms: "Terms of Service" },
};

export const COPY: Record<Lang, LandingCopy> = { id, en };
