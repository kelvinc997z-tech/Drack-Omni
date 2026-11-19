import {
  ChartColumn,
  Check,
  ChevronDown,
  ClipboardList,
  FileSpreadsheet,
  Link2,
  LogIn,
  PackageCheck,
  Plug,
  Printer,
  RefreshCw,
  ScanBarcode,
  ShoppingBasket,
  Undo2,
  Users,
  Warehouse,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { LandingBrand } from "@/components/landing/brand";
import { Chip as BoardChip, HeroBoard, PrintedLabel } from "@/components/landing/board";
import { ChannelMarks, MappingVignette, OrdersVignette, ProfitVignette, StockVignette, SyncCard } from "@/components/landing/vignettes";
import { ThemeToggle } from "@/components/theme-toggle";

const TITLE = "Drack Omni: back office untuk seller Shopee, TikTok Shop & Tokopedia";
const DESCRIPTION =
  "Satu back office untuk pesanan, stok multi-gudang, packing, kasir, dan laporan laba dari Shopee, TikTok Shop, dan Tokopedia. Stok dihitung dari gudang yang sama dan dikirim ke setiap listing.";

export const metadata: Metadata = {
  metadataBase: new URL("https://drack.online"),
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Drack Omni",
    locale: "id_ID",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/landing/dashboard.webp", width: 2160, height: 1350, alt: "Dashboard Drack Omni dalam mode demo" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/landing/dashboard.webp"] },
};

const NAV = [
  { href: "#fitur", label: "Fitur" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#faq", label: "FAQ" },
];

function LoginButton({ className = "" }: { className?: string }) {
  return (
    <Link href="/login" className={`btn-primary ${className}`}>
      <LogIn aria-hidden className="size-4" />
      Masuk
    </Link>
  );
}

function Chip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden className={`chip [&>svg]:size-[18px] ${className}`}>
      {children}
    </span>
  );
}

function SectionHeading({ id, eyebrow, title, lead, center = false }: { id: string; eyebrow: string; title: ReactNode; lead?: ReactNode; center?: boolean }) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <p className="board-mono font-semibold text-primary">{eyebrow}</p>
      <h2 id={id} className="mt-2 scroll-mt-24 text-[30px] leading-[1.1] font-bold tracking-[-0.015em] text-fg sm:text-[38px]">
        {title}
      </h2>
      {lead && <p className="mt-4 text-[17px] leading-relaxed text-muted">{lead}</p>}
    </div>
  );
}

/** Real screenshot of the app in demo mode, in a raised soft frame with an inset bezel. */
function Shot({ src, alt, width = 2160, height = 1350, priority = false, sizes = "(min-width: 1024px) 640px, 100vw" }: { src: string; alt: string; width?: number; height?: number; priority?: boolean; sizes?: string }) {
  return (
    <div className="soft rounded-xl p-2 sm:p-3">
      <div className="overflow-hidden rounded-[14px] border border-border-strong/40 bg-white shadow-[var(--shadow-inset-sm)]">
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          priority={priority}
          loading={priority ? undefined : "lazy"}
          // Static files: Cloudflare Workers has no image optimizer, the WebP files are already sized.
          unoptimized
          className="block h-auto w-full"
        />
      </div>
    </div>
  );
}

/** Section divider drawn like a board trace: a groove with nodes. Decorative. */
function TraceDivider() {
  return (
    <div aria-hidden className="mx-auto mb-16 flex max-w-6xl items-center gap-3 px-4 md:mb-24 md:px-6">
      <span className="board-led bg-primary" />
      <span className="board-vconn h-1.5! w-auto! flex-1" />
      <span className="board-mono text-muted">DO-1</span>
      <span className="board-vconn h-1.5! w-auto! flex-1" />
      <span className="board-led bg-primary" />
    </div>
  );
}

type Feature = { icon: ReactNode; title: string; body: ReactNode; span: string; extra?: ReactNode; accent?: boolean };

const FEATURES: Feature[] = [
  {
    icon: <ClipboardList />,
    title: "Pesanan semua toko, satu antrean",
    body: "Pesanan Shopee, TikTok Shop, Tokopedia, dan pesanan manual (WhatsApp, Instagram) masuk ke satu daftar dengan tab per status. Centang beberapa, lalu atur pengiriman, serahkan ke kurir, atau batalkan sekaligus.",
    span: "md:col-span-6 lg:col-span-7",
    extra: <OrdersVignette />,
  },
  {
    icon: <RefreshCw />,
    title: "Stok yang dikirim ke listing selalu dihitung ulang",
    body: "Tersedia = fisik dikurangi dipesan, dijumlah dari semua gudang. Buffer persen menyisakan cadangan, dan angka barunya dikirim ke setiap listing yang terhubung.",
    span: "md:col-span-6 lg:col-span-5",
    extra: <StockVignette />,
  },
  {
    icon: <Printer />,
    title: "Label, picking list, scan packing",
    body: "Cetak label dan invoice A4/A5, picking list per gudang dan rak, wave picking untuk banyak pesanan, dan scan barcode per barang sebelum paket ditutup.",
    span: "md:col-span-3 lg:col-span-4",
  },
  {
    icon: <Warehouse />,
    title: "Multi-gudang, rak, stock opname",
    body: "Stok per gudang dan lokasi rak, transfer antar gudang, penyesuaian dengan catatan, dan opname dengan scan. Semua tercatat di log mutasi.",
    span: "md:col-span-3 lg:col-span-4",
  },
  {
    icon: <Undo2 />,
    title: "Retur",
    body: "Ajukan retur dari pesanan, terima barang di gudang, lalu putuskan: barang layak jual kembali ke stok, refund tercatat di laba rugi.",
    span: "md:col-span-3 lg:col-span-4",
  },
  {
    icon: <Link2 />,
    title: "Master SKU, varian, bundle, mapping",
    body: "Satu SKU induk untuk banyak listing di banyak toko. Varian ukuran dan warna, bundle yang memotong stok komponennya, dan tanda merah untuk listing yang belum dipetakan.",
    span: "md:col-span-3 lg:col-span-4",
    extra: <MappingVignette />,
  },
  {
    icon: <ShoppingBasket />,
    title: "Purchase order, saran restock, pemasok",
    body: "Saran restock dari penjualan dan stok tersisa, PO ke pemasok, dan penerimaan barang yang langsung menambah stok gudang.",
    span: "md:col-span-3 lg:col-span-4",
  },
  {
    icon: <ScanBarcode />,
    title: "Kasir (POS) untuk toko fisik",
    body: "Scan atau cari SKU, pilih tunai, QRIS, transfer, atau kartu, lalu cetak struk 58 atau 80 mm. Stok outlet langsung terpotong dan listing ikut disinkronkan.",
    span: "md:col-span-3 lg:col-span-4",
  },
  {
    icon: <ChartColumn />,
    title: "Laporan laba, pencairan, pengeluaran",
    body: "Omzet, HPP, biaya marketplace, dan laba per toko dan per produk. Cocokkan dana yang dicairkan marketplace dengan perhitungan per pesanan, catat pengeluaran, dan lihat laba rugi per bulan.",
    span: "md:col-span-6 lg:col-span-6",
    extra: <ProfitVignette />,
    accent: true,
  },
  {
    icon: <Users />,
    title: "Peran pengguna",
    body: "Owner, Admin, Gudang, dan CS. Setiap peran hanya melihat menu yang boleh dibukanya, dan server memeriksa izin yang sama.",
    span: "md:col-span-3 lg:col-span-3",
  },
  {
    icon: <FileSpreadsheet />,
    title: "Export CSV",
    body: "Laporan penjualan, laba rugi, dan pencairan bisa diunduh ke CSV untuk Excel atau Google Sheets.",
    span: "md:col-span-3 lg:col-span-3",
  },
];

type Dive = { id: string; icon: ReactNode; eyebrow: string; title: string; body: string; facts: string[]; src: string; alt: string; height?: number };

const DIVES: Dive[] = [
  {
    id: "alur-pesanan",
    icon: <PackageCheck />,
    eyebrow: "Pesanan",
    title: "Dari pesanan masuk sampai diserahkan ke kurir",
    body: "Tarik pesanan dari semua toko, pilih gudang, atur pengiriman, cetak label, lalu tandai diserahkan. Stok fisik berkurang saat paket keluar.",
    facts: ["Tab status dengan jumlah: Belum Bayar, Perlu Diproses, Siap Kirim, Dalam Pengiriman", "Aksi massal untuk banyak pesanan sekaligus", "Cari dengan nomor pesanan, resi, nama pembeli, atau SKU"],
    src: "/landing/pesanan.webp",
    alt: "Halaman Pesanan Drack Omni dalam mode demo: tab status dengan jumlah, filter toko, dan daftar pesanan Shopee, TikTok Shop dan manual berstatus Perlu Diproses.",
  },
  {
    id: "alur-stok",
    icon: <RefreshCw />,
    eyebrow: "Stok",
    title: "Stok yang tetap benar di semua toko",
    body: "Drack Omni memegang stok gudang sebagai sumber angka. Marketplace hanya menerima hasilnya, jadi unit terakhir tidak terjual dua kali.",
    facts: ["Fisik, dipesan, dan tersedia per gudang dan per SKU", "Buffer persen untuk pesanan yang masuk hampir bersamaan", "Dikirim otomatis setelah pesanan dibayar, dikirim, dibatalkan, atau stok diubah"],
    src: "/landing/stok.webp",
    alt: "Halaman Stok & Gudang dalam mode demo: total unit, nilai persediaan, unit dipesan, dan tabel stok per SKU per gudang.",
  },
  {
    id: "alur-gudang",
    icon: <ScanBarcode />,
    eyebrow: "Gudang",
    title: "Pekerjaan gudang yang bisa dicek",
    body: "Wave picking mengumpulkan beberapa pesanan dalam satu pick list yang diurutkan menurut lokasi rak. Scan packing memastikan isi paket sesuai pesanan.",
    facts: ["Pick list diurut menurut rak, lalu SKU", "Satu scan, satu unit; paket lengkap langsung ditandai dipacking", "Stock opname dengan scan, selisih masuk log mutasi"],
    src: "/landing/wave.webp",
    alt: "Detail wave picking dalam mode demo: pick list Gudang Utama diurut menurut rak dengan SKU dan jumlah, dan daftar pesanan di wave.",
    height: 900,
  },
  {
    id: "alur-laba",
    icon: <ChartColumn />,
    eyebrow: "Keuangan",
    title: "Laba per toko dan per produk, bukan hanya omzet",
    body: "Laba rugi memotong HPP, biaya marketplace, selisih pencairan, refund retur, dan pengeluaran. Owner melihat toko mana yang benar-benar menghasilkan.",
    facts: ["Laba rugi per toko dan per bulan", "Pencairan dicocokkan dengan perhitungan per pesanan, selisih ditandai", "Pengeluaran dicatat per bulan dan per toko"],
    src: "/landing/laba.webp",
    alt: "Halaman Laba rugi dalam mode demo: omzet, laba kotor, pengeluaran dan laba bersih, grafik laba bersih per bulan, dan tabel laba rugi per toko.",
  },
];

const ROLES_TEAM: { role: string; does: string; sees: string }[] = [
  { role: "Owner", does: "Melihat laba per toko, mencocokkan pencairan, mengelola pengguna.", sees: "Semua menu" },
  { role: "Admin", does: "Memproses pesanan, menghubungkan toko, mengatur katalog dan stok.", sees: "Semua kecuali kelola pengguna" },
  { role: "Gudang", does: "Picking, scan packing, opname, menerima retur dan barang masuk.", sees: "Pesanan, stok, packing, retur" },
  { role: "CS", does: "Menjawab pembeli dengan status pesanan, mencatat retur, melayani kasir.", sees: "Lihat pesanan, retur, stok, kasir" },
];

const STEPS: { title: string; body: string }[] = [
  { title: "Sambungkan toko", body: "Masuk ke seller center lewat halaman otorisasi resmi marketplace dan izinkan Drack Omni membaca pesanan dan mengubah stok." },
  { title: "Petakan listing ke SKU", body: "Hubungkan setiap listing ke satu SKU di katalog. Listing yang belum dipetakan ditandai dan tidak ikut sinkron." },
  { title: "Atur stok dan buffer", body: "Isi stok awal per gudang dan rak, lalu tentukan berapa persen stok tersedia yang dikirim ke marketplace." },
  { title: "Proses pesanan harian", body: "Tarik pesanan, atur pengiriman, cetak label dan picking list. Yang tersisa setiap hari hanya langkah ini." },
];

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "Marketplace apa saja yang didukung?",
    a: "Shopee, TikTok Shop, dan Tokopedia. Shopee terhubung lewat Shopee Open Platform. TikTok Shop dan Tokopedia terhubung lewat TikTok Shop Partner Center, karena toko Tokopedia sekarang dikelola lewat sistem TikTok Shop. Lazada, Blibli, dan marketplace lain belum didukung. Pesanan dari WhatsApp, Instagram, atau toko fisik dicatat sebagai pesanan manual atau lewat kasir.",
  },
  {
    q: "Apakah saya harus memberikan password seller center?",
    a: "Tidak. Anda menghubungkan toko sendiri di halaman otorisasi milik marketplace, lalu marketplace memberi Drack Omni akses lewat API resmi. Password seller center tidak pernah diketik di Drack Omni.",
  },
  {
    q: "Kapan stok di marketplace berubah?",
    a: "Setiap kali ada pesanan dibayar, dikirim, atau dibatalkan, dan setiap kali stok gudang disesuaikan. Drack Omni menghitung ulang stok tersedia untuk SKU itu dan mengirimnya ke semua listing yang terhubung. Sinkron otomatis bisa dimatikan per toko.",
  },
  {
    q: "Apa gunanya buffer stok?",
    a: "Buffer menyisakan sebagian stok agar tidak terjual dobel saat beberapa pesanan masuk hampir bersamaan dari marketplace yang berbeda. Dengan buffer 90%, stok tersedia 34 dikirim sebagai 30 ke setiap listing. Kalau tidak butuh cadangan, atur ke 100%.",
  },
  {
    q: "Apakah bisa dipakai untuk toko fisik?",
    a: "Bisa. Kasir (POS) memakai stok gudang atau outlet yang sama, mendukung tunai, QRIS, transfer, dan kartu, dan mencetak struk 58 atau 80 mm. Stok yang terjual di kasir ikut dikirim ke listing marketplace.",
  },
  {
    q: "Bisakah setiap anggota tim punya akses berbeda?",
    a: "Bisa. Ada empat peran: Owner, Admin, Gudang, dan CS. Gudang tidak melihat keuangan, CS tidak bisa mengubah stok. Owner membuat dan menonaktifkan akun di halaman Pengguna.",
  },
  {
    q: "Bagaimana password dan sesi login disimpan?",
    a: "Halaman aplikasi hanya bisa dibuka setelah login. Password akun Drack Omni disimpan sebagai hash (scrypt), bukan teks asli, dan sesi login ditandatangani agar tidak bisa dipalsukan.",
  },
  {
    q: "Bagaimana cara mulai memakai Drack Omni?",
    a: "Pendaftaran mandiri belum dibuka. Akun dibuat oleh pengelola Drack Omni untuk setiap seller. Kalau Anda sudah punya akun, masuk lewat tombol Masuk di halaman ini.",
  },
  {
    q: "Bisakah data dibawa keluar?",
    a: "Bisa. Laporan penjualan per toko dan per produk, laba rugi, dan pencairan bisa diekspor ke CSV untuk Excel atau Google Sheets.",
  },
];

export default function LandingPage() {
  const year = new Date().getFullYear();
  return (
    <>
      <a href="#konten" className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-surface px-3 py-2 text-sm font-medium shadow-lg">
        Lewati ke konten
      </a>

      <header className="soft-bar sticky top-0 z-40 border-b border-soft-line shadow-[0_10px_20px_-14px_var(--neu-dark)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <LandingBrand />
          <nav aria-label="Navigasi halaman" className="flex items-center gap-1">
            <ul className="flex items-center gap-1 max-md:hidden">
              {NAV.map((n) => (
                <li key={n.href}>
                  <a href={n.href} className="btn-ghost">
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
            <LoginButton className="md:ml-2" />
          </nav>
        </div>
      </header>

      <main id="konten">
        {/* Hero: the board. Channels feed the Drack Omni chip; operations come out the other side,
            and a shipping label with the call to action prints out of the slot. */}
        <section aria-labelledby="hero-title" className="overflow-hidden px-4 pt-8 pb-14 md:px-6 md:pt-12 md:pb-20">
          <HeroBoard>
            <BoardChip
              title={<>Tiga marketplace, satu back office.</>}
              lead="Pesanan Shopee, TikTok Shop, dan Tokopedia masuk ke satu antrean. Stok dihitung dari gudang yang sama dan dikirim ke setiap listing. Packing, kasir, dan laporan laba ada di tempat yang sama."
            />
            <PrintedLabel />
          </HeroBoard>
        </section>

        {/* Product: the real dashboard with the stock card layered on it. */}
        <section aria-labelledby="produk" className="mx-auto max-w-6xl px-4 pb-20 md:px-6 md:pb-28">
          <SectionHeading
            id="produk"
            eyebrow="Tampilan aplikasi"
            title="Dashboard yang dibuka tim setiap pagi"
            lead="Omzet harian, antrian kerja, dan angka 30 hari dalam satu layar. Angka yang tampil berasal dari pesanan di Drack Omni, bukan input manual."
          />
          <figure className="relative mt-12">
            <Shot
              src="/landing/dashboard.webp"
              sizes="(min-width: 1152px) 1104px, 100vw"
              alt="Dashboard Drack Omni dalam mode demo: grafik omzet harian 30 hari, antrian kerja dengan jumlah pesanan perlu diproses dan siap kirim, dan angka omzet, laba kotor dan pesanan."
            />
            <div className="mt-6 flex justify-center lg:absolute lg:-bottom-10 lg:-left-6 lg:mt-0 xl:-left-12">
              <SyncCard />
            </div>
            <figcaption className="mt-4 text-center text-xs text-muted lg:mt-14">Tangkapan layar aplikasi dalam mode demo, berisi data contoh.</figcaption>
          </figure>
        </section>

        {/* Features: every module as a bento tile, sized by how often it is used. */}
        <section aria-labelledby="fitur" className="mx-auto max-w-6xl px-4 pb-20 md:px-6 md:pb-28">
          <SectionHeading
            id="fitur"
            eyebrow="Fitur"
            title="Semua yang dikerjakan tim seller setiap hari"
            lead="Dari pesanan masuk sampai laba per toko. Setiap modul memakai data yang sama, jadi angka stok, pesanan, dan laporan tidak perlu disalin antar file."
          />
          <div className="bento mt-12">
            {FEATURES.map((f, i) => (
              <article key={f.title} className={`tile flex flex-col gap-4 ${f.accent ? "tile-accent" : ""} ${f.span}`}>
                <div aria-hidden className="-mb-1 flex items-center justify-between">
                  <span className="board-mono text-muted">MOD-{String(i + 1).padStart(2, "0")}</span>
                  <span className="board-led bg-primary" />
                </div>
                <div className="flex items-center gap-3">
                  <Chip>{f.icon}</Chip>
                  <h3 className="text-[19px] leading-snug font-semibold text-fg">{f.title}</h3>
                </div>
                <p className="text-[15px] leading-relaxed text-muted">{f.body}</p>
                {f.extra && <div className="mt-auto">{f.extra}</div>}
              </article>
            ))}
            <article className="tile flex flex-col gap-4 md:col-span-6 md:flex-row md:items-center lg:col-span-12">
              <Chip>
                <Plug />
              </Chip>
              <div className="min-w-0 flex-1">
                <h3 className="text-[19px] leading-snug font-semibold text-fg">Terhubung lewat API resmi marketplace</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-muted">
                  Shopee lewat Shopee Open Platform, TikTok Shop dan Tokopedia lewat TikTok Shop Partner Center. Seller menghubungkan tokonya sendiri di halaman otorisasi marketplace; Drack Omni tidak
                  meminta password seller center.
                </p>
              </div>
              <ChannelMarks />
            </article>
          </div>
        </section>

        <TraceDivider />

        {/* Deep dives: the four strongest flows, alternating screenshot and text. */}
        <section aria-labelledby="cara-kerja" className="mx-auto max-w-6xl px-4 pb-20 md:px-6 md:pb-28">
          <SectionHeading id="cara-kerja" eyebrow="Cara kerja" title="Alur yang dipakai setiap hari" lead="Empat alur yang paling sering dikerjakan, seperti yang tampil di aplikasi." />
          <div className="mt-14 space-y-16 md:space-y-24">
            {DIVES.map((d, i) => (
              <article key={d.id} aria-labelledby={d.id} className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-14">
                <figure className={i % 2 ? "lg:order-2" : ""}>
                  <Shot src={d.src} alt={d.alt} height={d.height} />
                  <figcaption className="mt-3 text-xs text-muted">Mode demo, data contoh.</figcaption>
                </figure>
                <div className={i % 2 ? "lg:order-1" : ""}>
                  <div className="flex items-center gap-3">
                    <Chip>{d.icon}</Chip>
                    <p className="eyebrow text-primary">{d.eyebrow}</p>
                  </div>
                  <h3 id={d.id} className="mt-4 text-[26px] leading-[1.15] font-bold tracking-[-0.01em] text-fg sm:text-[30px]">
                    {d.title}
                  </h3>
                  <p className="mt-3 text-[16px] leading-relaxed text-muted">{d.body}</p>
                  <ul className="mt-5 space-y-3">
                    {d.facts.map((f) => (
                      <li key={f} className="flex items-start gap-3 text-[15px] text-fg">
                        <span aria-hidden className="soft-inset mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-primary">
                          <Check className="size-3.5" strokeWidth={2.5} />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        <TraceDivider />

        {/* Who: the four roles and what each does in the app. */}
        <section aria-labelledby="untuk-siapa" className="mx-auto max-w-6xl px-4 pb-20 md:px-6 md:pb-28">
          <SectionHeading id="untuk-siapa" eyebrow="Untuk siapa" title="Satu aplikasi, empat pekerjaan" lead="Setiap anggota tim membuka halaman yang sama, dengan menu sesuai perannya." />
          <ul className="mt-12 grid gap-5 sm:grid-cols-2 md:gap-6 lg:grid-cols-4">
            {ROLES_TEAM.map((r) => (
              <li key={r.role} className="tile flex flex-col">
                <h3 className="text-[22px] font-bold text-fg">{r.role}</h3>
                <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted">{r.does}</p>
                <p className="soft-inset mt-4 rounded-md px-3 py-2 text-[13px] font-semibold text-neutral-strong">{r.sees}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Getting started: the real setup order. */}
        <section aria-labelledby="mulai" className="mx-auto max-w-6xl px-4 pb-20 md:px-6 md:pb-28">
          <SectionHeading id="mulai" eyebrow="Cara mulai" title="Dari toko terhubung sampai paket dikirim" lead="Tiga langkah pertama cukup sekali. Setelah itu yang tersisa adalah pekerjaan harian." />
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 md:gap-6 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className={`tile ${i === STEPS.length - 1 ? "tile-accent" : ""}`}>
                <span aria-hidden className="chip text-[17px] font-bold">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-[19px] font-semibold text-fg">
                  <span className="sr-only">Langkah {i + 1}: </span>
                  {s.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* FAQ: native <details>, no JS. */}
        <section aria-labelledby="faq" className="mx-auto max-w-6xl px-4 pb-20 md:px-6 md:pb-28">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-14">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <SectionHeading id="faq" eyebrow="FAQ" title="Pertanyaan yang sering muncul" />
            </div>
            <div className="tile divide-y divide-border py-1 md:py-2">
              {FAQ.map((f) => (
                <details key={f.q} className="group">
                  <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 text-[16px] font-semibold hover:text-primary [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" />
                  </summary>
                  <div className="max-w-2xl pb-5 text-[15px] leading-relaxed text-muted">{f.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA: for people who already have an account, since sign-up is not open. */}
        <section aria-labelledby="cta-title" className="mx-auto max-w-6xl px-4 pb-20 md:px-6 md:pb-28">
          <div className="tile tile-accent flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between md:p-10">
            <div className="max-w-xl">
              <h2 id="cta-title" className="text-[28px] leading-tight font-bold tracking-[-0.01em] text-fg sm:text-[34px]">
                Antrean pesanan hari ini menunggu di dashboard
              </h2>
              <p className="mt-2 text-[16px] text-muted">Masuk dengan akun Drack Omni Anda untuk melanjutkan.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/login" className="btn min-h-12 shrink-0 border-white bg-white px-6 text-base text-[#17357a] hover:text-[#17357a]">
                <LogIn aria-hidden className="size-4" />
                Masuk
              </Link>
              <a href="#fitur" className="btn-ghost min-h-12 px-5 text-base text-white hover:text-white">
                Lihat semua fitur
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="soft-bar border-t border-soft-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:flex-row md:items-center md:justify-between md:px-6">
          <div>
            <LandingBrand subtitle={false} />
            <p className="mt-1 text-xs text-muted">© {year} PT Drack Things Indonesia. Drack Omni adalah ERP omnichannel untuk seller Shopee, TikTok Shop, dan Tokopedia.</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
            <nav aria-label="Tautan footer">
              <ul className="flex flex-wrap items-center gap-1 max-md:-ml-3.5">
                {NAV.map((n) => (
                  <li key={n.href}>
                    <a href={n.href} className="btn-ghost">
                      {n.label}
                    </a>
                  </li>
                ))}
                <li>
                  <Link href="/login" className="btn-ghost">
                    Masuk
                  </Link>
                </li>
                <li>
                  <Link href="/kebijakan-privasi" className="btn-ghost">
                    Kebijakan Privasi
                  </Link>
                </li>
                <li>
                  <Link href="/syarat-layanan" className="btn-ghost">
                    Syarat Layanan
                  </Link>
                </li>
              </ul>
            </nav>
            <ThemeToggle className="w-full sm:w-64" />
          </div>
        </div>
      </footer>
    </>
  );
}
