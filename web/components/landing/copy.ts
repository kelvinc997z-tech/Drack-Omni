/*
 * Landing page copy, Indonesian (/) and English (/en). One typed dictionary per language so the
 * two pages always have the same sections. Headings are one colour; { pre, hl, post } is kept so
 * a phrase can be emphasised again later without changing the data shape.
 */
export type Lang = "id" | "en";
type Title = { pre: string; hl: string; post: string };
type Item = { title: string; body: string };

export type LandingCopy = {
  meta: { title: string; description: string; ogAlt: string };
  nav: { features: string; how: string; faq: string; signIn: string; signUp: string; skip: string; pageNav: string; footerNav: string; langLabel: string };
  hero: { line1: string; pixel: string; lead: string; primary: string; secondary: string; channels: string; webAlt: string; phoneAlt: string; caption: string };
  problems: { eyebrow: string; title: Title; before: string; after: string; items: { pain: string; fix: string }[] };
  flow: { eyebrow: string; title: Title; lead: string; stepLabel: string; steps: { title: string; body: string; alt: string }[]; caption: string };
  features: { eyebrow: string; title: Title; lead: string; tabsLabel: string; items: Item[]; groups: { label: string; lead: string; items: number[] }[] };
  ai: { eyebrow: string; title: Title; lead: string; points: string[]; alt: string; caption: string };
  mobile: { eyebrow: string; title: Title; lead: string; points: string[]; alts: [string, string]; caption: string };
  faq: { eyebrow: string; title: Title; more: string; top: number[]; items: { q: string; a: string }[] };
  cta: { title: Title; lead: string; primary: string; contact: string };
  footer: { tagline: string; privacy: string; terms: string };
};

const id: LandingCopy = {
  meta: {
    title: "Drack Omni: satu back office untuk Shopee, TikTok Shop & Tokopedia",
    description:
      "Pesanan Shopee, TikTok Shop, dan Tokopedia dalam satu antrean, stok dari satu gudang yang dikirim ke semua listing, dan laba per toko. Di web dan Android.",
    ogAlt: "Dashboard Drack Omni dengan data demo",
  },
  nav: { features: "Fitur", how: "Alur kerja", faq: "FAQ", signIn: "Masuk", signUp: "Daftar", skip: "Lewati ke konten", pageNav: "Navigasi halaman", footerNav: "Tautan footer", langLabel: "Bahasa" },
  hero: {
    line1: "Tiga marketplace,",
    pixel: "satu back office.",
    lead: "Pesanan dari semua toko masuk ke satu antrean. Stok dihitung dari gudang Anda dan dikirim ke setiap listing. Laba dihitung per toko, bukan ditebak.",
    primary: "Daftar sekarang",
    secondary: "Masuk",
    channels: "Shopee lewat Open Platform · TikTok Shop dan Tokopedia lewat API resmi TikTok Shop",
    webAlt: "Dashboard Drack Omni di web dengan data demo: omzet harian 30 hari dan antrian kerja.",
    phoneAlt: "Dashboard aplikasi Android Drack Omni dengan data demo: omzet 30 hari dan antrian kerja.",
    caption: "Web dan aplikasi Android, data demo.",
  },
  problems: {
    eyebrow: "Kenapa pindah",
    title: { pre: "Yang biasanya dikerjakan manual, ", hl: "dikerjakan sistem", post: "." },
    before: "Tanpa Drack Omni",
    after: "Dengan Drack Omni",
    items: [
      {
        pain: "Tiga seller center terbuka sekaligus, pesanan disalin ke spreadsheet satu per satu.",
        fix: "Satu antrean untuk semua toko. Atur pengiriman, cetak label, dan picking list untuk banyak pesanan sekaligus.",
      },
      {
        pain: "Stok diubah manual di setiap toko. Unit terakhir terjual dua kali dan pesanan terpaksa dibatalkan.",
        fix: "Stok dihitung dari gudang dan dikirim otomatis ke setiap listing tiap kali pesanan dibayar, dikirim, atau dibatalkan.",
      },
      {
        pain: "Omzet kelihatan, labanya ditebak. Biaya admin, ongkir, dan HPP tercecer di banyak file.",
        fix: "Laba per toko dan per produk setelah HPP, biaya marketplace, refund, dan pengeluaran.",
      },
    ],
  },
  flow: {
    eyebrow: "Alur kerja",
    title: { pre: "Satu alur dari pesanan ", hl: "sampai laba", post: "." },
    lead: "Empat langkah yang dikerjakan setiap hari, di aplikasi yang sama.",
    stepLabel: "Langkah",
    steps: [
      { title: "Pesanan masuk ke satu antrean", body: "Tab status dengan jumlah, filter toko, dan aksi massal untuk pesanan dari semua kanal.", alt: "Halaman Pesanan dengan tab status dan daftar pesanan Shopee, TikTok Shop, dan manual, data demo." },
      { title: "Label, picking, dan scan packing", body: "Cetak label dan picking list per rak, lalu scan setiap barang sebelum paket ditutup.", alt: "Halaman Scan packing dengan kolom scan dan antrean packing, data demo." },
      { title: "Stok tersinkron ke setiap listing", body: "Fisik dikurangi dipesan, per gudang. Angka barunya dikirim ke semua listing yang terhubung.", alt: "Halaman Stok & Gudang dengan total unit, nilai persediaan, dan stok per SKU, data demo." },
      { title: "Laba per toko terlihat jelas", body: "Laba rugi per toko dan per bulan, pencairan dicocokkan dengan perhitungan per pesanan.", alt: "Halaman Laba rugi dengan omzet, laba kotor, laba bersih, dan tabel per toko, data demo." },
    ],
    caption: "Tangkapan layar aplikasi web dengan data demo.",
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
  ai: {
    eyebrow: "AI Agent",
    title: { pre: "AI mengusulkan, ", hl: "Anda yang memutuskan", post: "." },
    lead: "AI membaca antrean pesanan dan stok di gudang, lalu menyusun usulan langkah untuk setiap pesanan beserta alasannya.",
    points: [
      "Usulan per pesanan: konfirmasi bayar, atur pengiriman, serahkan ke kurir, atau tahan dulu.",
      "Anda mencentang mana yang dijalankan. Tidak ada yang berubah tanpa persetujuan.",
      "AI tidak bisa membatalkan pesanan atau mengubah harga. Nama, telepon, dan alamat pembeli tidak dikirim ke AI.",
    ],
    alt: "Halaman Agent pesanan, langkah Tinjau usulan: daftar usulan atur pengiriman per pesanan dengan alasan, tiga dicentang dan tombol Jalankan 3 pesanan.",
    caption: "Contoh usulan dengan data demo.",
  },
  mobile: {
    eyebrow: "Web dan Android",
    title: { pre: "Bisa dari ", hl: "HP", post: "." },
    lead: "Aplikasi Android memakai data yang sama dengan web. Cek antrian, proses pesanan, dan lihat stok dari gudang atau di jalan.",
    points: [
      "Dashboard, Pesanan, Stok, Katalog, dan menu Lainnya, sama seperti di web.",
      "Ubah status pesanan, cetak label dan picking list langsung dari HP.",
      "Notifikasi saat ada pesanan baru masuk atau stok menipis.",
    ],
    alts: ["Aplikasi Android Drack Omni: Dashboard dengan omzet 30 hari dan antrian kerja, data demo.", "Aplikasi Android Drack Omni: daftar Pesanan berstatus Perlu Diproses, data demo."],
    caption: "Tampilan aplikasi Android dengan data demo.",
  },
  faq: {
    eyebrow: "FAQ",
    title: { pre: "Pertanyaan yang ", hl: "sering muncul", post: "" },
    more: "Lihat semua pertanyaan",
    top: [0, 1, 2, 6, 8, 9],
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
    lead: "Daftar dengan email, dashboard bisnis Anda siap dalam beberapa menit.",
    primary: "Daftar sekarang",
    contact: "Hubungi kami",
  },
  footer: { tagline: "ERP omnichannel untuk seller Shopee, TikTok Shop, dan Tokopedia.", privacy: "Kebijakan Privasi", terms: "Syarat Layanan" },
};

const en: LandingCopy = {
  meta: {
    title: "Drack Omni: one back office for Shopee, TikTok Shop & Tokopedia",
    description:
      "Shopee, TikTok Shop and Tokopedia orders in one queue, stock from one warehouse pushed to every listing, and profit per store. On the web and Android.",
    ogAlt: "Drack Omni dashboard with demo data",
  },
  nav: { features: "Features", how: "Workflow", faq: "FAQ", signIn: "Sign in", signUp: "Sign up", skip: "Skip to content", pageNav: "Page navigation", footerNav: "Footer links", langLabel: "Language" },
  hero: {
    line1: "Three marketplaces,",
    pixel: "one back office.",
    lead: "Orders from every store land in one queue. Stock is counted from your warehouse and pushed to every listing. Profit is calculated per store, not guessed.",
    primary: "Create an account",
    secondary: "Sign in",
    channels: "Shopee via its Open Platform · TikTok Shop and Tokopedia via the official TikTok Shop API",
    webAlt: "Drack Omni web dashboard with demo data: 30-day daily revenue and the work queue.",
    phoneAlt: "Drack Omni Android app dashboard with demo data: 30-day revenue and the work queue.",
    caption: "Web and Android app, demo data.",
  },
  problems: {
    eyebrow: "Why switch",
    title: { pre: "The manual work, ", hl: "done by the system", post: "." },
    before: "Without Drack Omni",
    after: "With Drack Omni",
    items: [
      {
        pain: "Three seller centers open at once, orders copied into a spreadsheet one by one.",
        fix: "One queue for every store. Arrange shipping, print labels and pick lists for many orders at once.",
      },
      {
        pain: "Stock edited by hand in each store. The last unit sells twice and an order gets cancelled.",
        fix: "Stock is counted from the warehouse and pushed to every listing whenever an order is paid, shipped or cancelled.",
      },
      {
        pain: "Revenue is visible, profit is a guess. Fees, shipping and cost of goods sit in different files.",
        fix: "Profit per store and per product after cost of goods, marketplace fees, refunds and expenses.",
      },
    ],
  },
  flow: {
    eyebrow: "Workflow",
    title: { pre: "One flow from order ", hl: "to profit", post: "." },
    lead: "The four steps your team does every day, in one app.",
    stepLabel: "Step",
    steps: [
      { title: "Orders land in one queue", body: "Status tabs with counts, store filters and bulk actions for orders from every channel.", alt: "Orders page with status tabs and Shopee, TikTok Shop and manual orders, demo data." },
      { title: "Labels, picking and scan packing", body: "Print labels and pick lists by bin, then scan every item before the parcel is sealed.", alt: "Scan packing page with the scan field and packing queue, demo data." },
      { title: "Stock synced to every listing", body: "On hand minus reserved, per warehouse. The new number goes to every linked listing.", alt: "Stock & Warehouse page with total units, inventory value and stock per SKU, demo data." },
      { title: "Profit per store, in plain view", body: "Profit and loss per store and per month, with payouts matched against each order.", alt: "Profit and loss page with revenue, gross profit, net profit and a table per store, demo data." },
    ],
    caption: "Screenshots of the web app with demo data.",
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
  ai: {
    eyebrow: "AI Agent",
    title: { pre: "The AI suggests, ", hl: "you decide", post: "." },
    lead: "The AI reads the order queue and warehouse stock, then drafts a step for each order with its reason.",
    points: [
      "A suggestion per order: confirm payment, arrange shipping, hand to courier, or hold.",
      "You tick the ones to run. Nothing changes without your approval.",
      "It cannot cancel orders or change prices. Buyer names, phone numbers and addresses are never sent to it.",
    ],
    alt: "Order Agent page, Review step: suggested shipping steps per order with reasons, three ticked and a Run 3 orders button.",
    caption: "Example suggestions with demo data.",
  },
  mobile: {
    eyebrow: "Web and Android",
    title: { pre: "Run it from ", hl: "your phone", post: "." },
    lead: "The Android app uses the same data as the web app. Check the queue, process orders and look up stock from the warehouse floor or on the road.",
    points: [
      "Dashboard, Orders, Stock, Catalog and More, the same as on the web.",
      "Change order status, print labels and pick lists straight from your phone.",
      "Notifications for new orders and low stock.",
    ],
    alts: ["Drack Omni Android app: Dashboard with 30-day revenue and the work queue, demo data.", "Drack Omni Android app: Orders list filtered to To Process, demo data."],
    caption: "Android app views with demo data.",
  },
  faq: {
    eyebrow: "FAQ",
    title: { pre: "Common ", hl: "questions", post: "" },
    more: "See all questions",
    top: [0, 1, 2, 6, 8, 9],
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
    lead: "Sign up with your email; your business dashboard is ready in a few minutes.",
    primary: "Create an account",
    contact: "Contact us",
  },
  footer: { tagline: "Omnichannel back office for Shopee, TikTok Shop and Tokopedia sellers.", privacy: "Privacy Policy", terms: "Terms of Service" },
};

export const COPY: Record<Lang, LandingCopy> = { id, en };
