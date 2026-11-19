import {
  ArrowRight,
  ChartColumn,
  ChevronDown,
  ClipboardList,
  FileSpreadsheet,
  Link2,
  LogIn,
  Plug,
  Printer,
  RefreshCw,
  ScanBarcode,
  ShoppingBasket,
  Undo2,
  Users,
  Warehouse,
} from "lucide-react";
import type { Metadata, Viewport } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BarcodeArt, ChartArt, ParcelsArt, ShelvesArt } from "@/components/landing/art";
import { Board, CoreChip } from "@/components/landing/board";
import { BoardLive } from "@/components/landing/board-live";
import { LandingBrand } from "@/components/landing/brand";
import { IndonesiaMap } from "@/components/landing/indonesia-map";
import { PixelWord } from "@/components/landing/pixel-word";

const TITLE = "Drack Omni: satu back office untuk Shopee, TikTok Shop & Tokopedia";
const DESCRIPTION =
  "Pesanan, stok multi-gudang, packing, kasir, dan laporan laba dari Shopee, TikTok Shop, dan Tokopedia dalam satu back office. Stok dihitung dari gudang yang sama dan dikirim ke setiap listing.";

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

// The landing page is always dark.
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

const NAV = [
  { href: "#fitur", label: "Fitur" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#faq", label: "FAQ" },
];

/** Section heading: mono eyebrow, large title (highlight words with <Hl>), optional lead. */
function Heading({ id, eyebrow, children, lead, center = false, as: As = "h2" }: { id: string; eyebrow?: string; children: ReactNode; lead?: ReactNode; center?: boolean; as?: "h2" | "h3" }) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      {eyebrow && <p className="lp-eyebrow">{eyebrow}</p>}
      <As id={id} className="mt-3 scroll-mt-24 text-[32px] leading-[1.08] font-bold tracking-[-0.02em] text-white sm:text-[44px]">
        {children}
      </As>
      {lead && <p className="mt-4 text-[17px] leading-relaxed text-[#a3adbd]">{lead}</p>}
    </div>
  );
}

function Hl({ children }: { children: ReactNode }) {
  return <span className="lp-hl">{children}</span>;
}

/** Real screenshot, floating on black with a soft blue under-glow. */
function Shot({ src, alt, sizes = "(min-width: 1024px) 760px, 100vw" }: { src: string; alt: string; sizes?: string }) {
  return (
    <div className="lp-shot">
      <Image src={src} alt={alt} width={2160} height={1350} sizes={sizes} loading="lazy" unoptimized className="block h-auto w-full rounded-[12px]" />
    </div>
  );
}

/** Small white stat card that overlaps a screenshot; figures are copied from the demo data shown in it. */
function StatCard({ label, value, note, className = "" }: { label: string; value: string; note: string; className?: string }) {
  return (
    <div aria-hidden className={`lp-stat ${className}`}>
      <p className="text-[12px] font-semibold tracking-[0.06em] text-[#46526a] uppercase">{label}</p>
      <p className="mt-1 text-[26px] leading-tight font-bold text-[#0f1d33] tabular-nums">{value}</p>
      <p className="mt-0.5 text-[12px] text-[#46526a]">{note}</p>
    </div>
  );
}

const ADVANTAGES: { title: string; body: string; art: ReactNode }[] = [
  { title: "Pesanan", body: "Semua toko dalam satu antrean, diproses sekaligus.", art: <ParcelsArt /> },
  { title: "Stok", body: "Satu angka stok untuk setiap listing di setiap toko.", art: <BarcodeArt /> },
  { title: "Gudang", body: "Rak, picking, scan packing, dan opname yang tercatat.", art: <ShelvesArt /> },
  { title: "Laba", body: "Laba per toko dan per produk setelah semua biaya.", art: <ChartArt /> },
];

type Product = { id: string; eyebrow: string; title: ReactNode; body: string; points: string[]; src: string; alt: string; cards: { label: string; value: string; note: string }[] };

const PRODUCTS: Product[] = [
  {
    id: "produk-dashboard",
    eyebrow: "Dashboard",
    title: (
      <>
        Pekerjaan hari ini, <Hl>dalam satu layar</Hl>.
      </>
    ),
    body: "Omzet harian, pesanan yang perlu diproses, listing yang belum dipetakan, dan stok yang menipis. Angka berasal dari pesanan di Drack Omni, bukan input manual.",
    points: ["Antrian kerja dengan jumlah per status", "Omzet, laba kotor, dan pesanan 30 hari", "Produk terlaris dan stok menipis"],
    src: "/landing/dashboard.webp",
    alt: "Dashboard Drack Omni dalam mode demo: grafik omzet harian 30 hari, antrian kerja, dan angka omzet, laba kotor dan pesanan.",
    cards: [
      { label: "Perlu diproses", value: "6", note: "Pesanan, data demo" },
      { label: "Omzet 30 hari", value: "Rp 55.020.000", note: "Data demo" },
    ],
  },
  {
    id: "produk-stok",
    eyebrow: "Stok & gudang",
    title: (
      <>
        Stok yang <Hl>tetap benar</Hl> di setiap listing.
      </>
    ),
    body: "Tersedia = fisik dikurangi dipesan, dijumlah dari semua gudang. Setiap pesanan dibayar, dikirim, atau dibatalkan, angka barunya dikirim ke semua listing yang terhubung.",
    points: ["Stok per gudang dan lokasi rak", "Buffer persen untuk pesanan yang masuk bersamaan", "Transfer, penyesuaian, dan opname masuk log mutasi"],
    src: "/landing/stok.webp",
    alt: "Halaman Stok & Gudang dalam mode demo: total unit, nilai persediaan, dan tabel stok per SKU per gudang.",
    cards: [
      { label: "Total unit", value: "1.081", note: "Di semua gudang, data demo" },
      { label: "Nilai persediaan", value: "Rp 58.540.000", note: "HPP, data demo" },
    ],
  },
  {
    id: "produk-laba",
    eyebrow: "Keuangan",
    title: (
      <>
        Laba per toko, <Hl>bukan cuma omzet</Hl>.
      </>
    ),
    body: "Laba rugi memotong HPP, biaya marketplace, selisih pencairan, refund retur, dan pengeluaran. Owner melihat toko mana yang benar-benar menghasilkan.",
    points: ["Laba rugi per toko dan per bulan", "Pencairan dicocokkan dengan perhitungan per pesanan", "Export CSV untuk Excel atau Google Sheets"],
    src: "/landing/laba.webp",
    alt: "Halaman Laba rugi dalam mode demo: omzet, laba kotor, pengeluaran dan laba bersih, grafik per bulan, dan tabel per toko.",
    cards: [
      { label: "Laba bersih", value: "Rp 3.660.604", note: "Periode demo" },
      { label: "Margin", value: "6,7%", note: "Data demo" },
    ],
  },
];

const FEATURES: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <ClipboardList />, title: "Pesanan multi-toko", body: "Shopee, TikTok Shop, Tokopedia, dan pesanan manual dalam satu daftar; aksi massal." },
  { icon: <Printer />, title: "Label, picking list, packing", body: "Label dan invoice A4/A5, picking per rak, wave picking, scan packing." },
  { icon: <Undo2 />, title: "Retur", body: "Terima di gudang, barang layak jual kembali ke stok, refund tercatat." },
  { icon: <Warehouse />, title: "Multi-gudang dan opname", body: "Stok per gudang dan rak, transfer, penyesuaian, opname dengan scan." },
  { icon: <ShoppingBasket />, title: "Pembelian", body: "Purchase order, saran restock dari penjualan, data pemasok." },
  { icon: <Link2 />, title: "Master SKU dan mapping", body: "Varian, bundle, satu SKU untuk banyak listing, buffer stok." },
  { icon: <RefreshCw />, title: "Sinkron stok otomatis", body: "Angka baru dikirim ke listing setelah setiap perubahan; bisa dimatikan per toko." },
  { icon: <ScanBarcode />, title: "Kasir (POS)", body: "Tunai, QRIS, transfer, kartu; struk 58 atau 80 mm; stok outlet terpotong." },
  { icon: <ChartColumn />, title: "Laporan dan keuangan", body: "Laba per toko dan produk, pencairan, pengeluaran, laba rugi bulanan." },
  { icon: <Users />, title: "Peran pengguna", body: "Owner, Admin, Gudang, dan CS dengan menu dan izin masing-masing." },
  { icon: <FileSpreadsheet />, title: "Export CSV", body: "Laporan penjualan, laba rugi, dan pencairan ke CSV." },
  { icon: <Plug />, title: "API resmi marketplace", body: "Seller menghubungkan tokonya sendiri; tanpa password seller center." },
];

const ROLES: { role: string; does: string; sees: string }[] = [
  { role: "Owner", does: "Melihat laba per toko, mencocokkan pencairan, mengelola pengguna.", sees: "Semua menu" },
  { role: "Admin", does: "Memproses pesanan, menghubungkan toko, mengatur katalog dan stok.", sees: "Semua kecuali kelola pengguna" },
  { role: "Gudang", does: "Picking, scan packing, opname, menerima retur dan barang masuk.", sees: "Pesanan, stok, packing, retur" },
  { role: "CS", does: "Menjawab pembeli dengan status pesanan, mencatat retur, melayani kasir.", sees: "Pesanan, retur, stok, kasir" },
];

const STEPS: { title: string; body: string }[] = [
  { title: "Sambungkan toko", body: "Masuk ke seller center lewat halaman otorisasi resmi marketplace dan izinkan akses pesanan dan stok." },
  { title: "Petakan listing ke SKU", body: "Hubungkan setiap listing ke satu SKU. Listing yang belum dipetakan ditandai dan tidak ikut sinkron." },
  { title: "Atur stok dan buffer", body: "Isi stok awal per gudang dan rak, lalu tentukan persen stok yang dikirim ke marketplace." },
  { title: "Proses pesanan harian", body: "Tarik pesanan, atur pengiriman, cetak label dan picking list. Yang tersisa setiap hari hanya langkah ini." },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Marketplace apa saja yang didukung?",
    a: "Shopee, TikTok Shop, dan Tokopedia. Shopee terhubung lewat Shopee Open Platform; TikTok Shop dan Tokopedia lewat TikTok Shop Partner Center, karena toko Tokopedia sekarang dikelola lewat sistem TikTok Shop. Pesanan dari WhatsApp, Instagram, atau toko fisik dicatat sebagai pesanan manual atau lewat kasir.",
  },
  {
    q: "Apakah saya harus memberikan password seller center?",
    a: "Tidak. Anda menghubungkan toko sendiri di halaman otorisasi milik marketplace, lalu marketplace memberi Drack Omni akses lewat API resmi.",
  },
  {
    q: "Kapan stok di marketplace berubah?",
    a: "Setiap kali ada pesanan dibayar, dikirim, atau dibatalkan, dan setiap kali stok gudang disesuaikan. Drack Omni menghitung ulang stok tersedia dan mengirimnya ke semua listing yang terhubung. Sinkron otomatis bisa dimatikan per toko.",
  },
  {
    q: "Apa gunanya buffer stok?",
    a: "Buffer menyisakan sebagian stok agar tidak terjual dobel saat beberapa pesanan masuk hampir bersamaan. Dengan buffer 90%, stok tersedia 34 dikirim sebagai 30 ke setiap listing. Kalau tidak butuh cadangan, atur ke 100%.",
  },
  {
    q: "Apakah bisa dipakai untuk toko fisik?",
    a: "Bisa. Kasir (POS) memakai stok gudang atau outlet yang sama, mendukung tunai, QRIS, transfer, dan kartu, dan mencetak struk 58 atau 80 mm.",
  },
  {
    q: "Bisakah setiap anggota tim punya akses berbeda?",
    a: "Bisa. Ada empat peran: Owner, Admin, Gudang, dan CS. Gudang tidak melihat keuangan, CS tidak bisa mengubah stok.",
  },
  {
    q: "Bagaimana cara mulai memakai Drack Omni?",
    a: "Pendaftaran mandiri belum dibuka. Akun dibuat oleh pengelola Drack Omni untuk setiap seller. Kalau Anda sudah punya akun, masuk lewat tombol Masuk.",
  },
  {
    q: "Bisakah data dibawa keluar?",
    a: "Bisa. Laporan penjualan per toko dan per produk, laba rugi, dan pencairan bisa diekspor ke CSV.",
  },
];

export default function LandingPage() {
  const year = new Date().getFullYear();
  return (
    <div className="lp">
      <a href="#konten" className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-white px-3 py-2 text-sm font-semibold text-black">
        Lewati ke konten
      </a>

      <header className="absolute inset-x-0 top-0 z-40">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <LandingBrand subtitle={false} />
          <nav aria-label="Navigasi halaman" className="flex items-center gap-1">
            <ul className="flex items-center gap-1 max-md:hidden">
              {NAV.map((n) => (
                <li key={n.href}>
                  <a href={n.href} className="lp-link">
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
            <Link href="/login" className="lp-btn ml-2 min-h-11 px-5">
              <LogIn aria-hidden className="size-4" />
              Masuk
            </Link>
          </nav>
        </div>
      </header>

      <main id="konten">
        {/* Hero: aurora, the headline with a dot-matrix phrase, two pill actions. */}
        <BoardLive className="lp-hero relative isolate overflow-hidden">
          <div aria-hidden className="lp-aurora" />
          <section aria-labelledby="hero-title" className="mx-auto max-w-5xl px-4 pt-36 pb-20 text-center md:px-6 md:pt-48 md:pb-28">
            <p className="lp-eyebrow justify-center">
              <span className="lp-dot bg-ch-shopee" /> Shopee <span className="lp-dot bg-ch-tiktok" /> TikTok Shop <span className="lp-dot bg-ch-tokopedia" /> Tokopedia
            </p>
            <h1 id="hero-title" className="mt-6 text-[40px] leading-[1.04] font-bold tracking-[-0.025em] text-white sm:text-[56px] lg:text-[68px]">
              <span className="block">Tiga marketplace,</span>
              <PixelWord text="satu back office." className="mx-auto mt-2 block w-full max-w-[820px] sm:mt-3" />
            </h1>
            <p className="mx-auto mt-7 max-w-2xl text-[18px] leading-relaxed text-[#a3adbd]">
              Drack Omni menarik pesanan Shopee, TikTok Shop, dan Tokopedia ke satu antrean, menghitung stok dari gudang yang sama, lalu mengirim angka terbaru ke setiap listing. Packing, kasir, dan
              laporan laba ada di tempat yang sama.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link href="/login" className="lp-btn lp-btn-glow min-h-12 px-7 text-[16px]">
                <span>
                  Masuk ke <span className="lp-hl">dashboard</span>
                </span>
              </Link>
              <a href="#fitur" className="lp-btn min-h-12 px-7 text-[16px]">
                Lihat semua fitur
                <ArrowRight aria-hidden className="size-4" />
              </a>
            </div>
          </section>
        </BoardLive>

        {/* Map: who it is for, honestly. */}
        <section aria-labelledby="peta" className="relative mx-auto flex max-w-6xl flex-col-reverse gap-6 px-4 py-10 sm:block md:px-6 md:py-16">
          <IndonesiaMap className="mx-auto block w-full max-w-5xl opacity-75" />
          <div className="pointer-events-none grid place-items-center px-4 sm:absolute sm:inset-0">
            <div className="text-center">
              <h2 id="peta" className="lp-map-title text-[34px] leading-tight font-bold tracking-[-0.02em] text-white sm:text-[56px]">
                Untuk seller di seluruh Indonesia
              </h2>
              <p className="lp-eyebrow mt-3 justify-center">Pesanan dari kota mana pun, diproses dari gudang Anda</p>
            </div>
          </div>
        </section>

        {/* Advantages: four dark tiles with monochrome illustrations. */}
        <section aria-labelledby="keunggulan" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <h2 id="keunggulan" className="mx-auto max-w-2xl text-center text-[18px] leading-relaxed text-[#a3adbd]">
            ERP omnichannel untuk seller marketplace: pesanan, stok, gudang, dan laba di satu tempat.
          </h2>
          <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {ADVANTAGES.map((a) => (
              <li key={a.title} className="lp-tile flex flex-col items-center px-3 pt-5 pb-5 text-center sm:px-5 sm:pt-6 sm:pb-6">
                <div className="w-full max-w-[220px]">{a.art}</div>
                <h3 className="mt-3 text-[18px] font-semibold text-white sm:mt-4 sm:text-[20px]">{a.title}</h3>
                <p className="mt-1 text-[14px] leading-relaxed text-[#a3adbd] sm:text-[15px]">{a.body}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Product: real screenshots floating, with stat cards from the demo data. */}
        <section aria-label="Tampilan aplikasi" className="mx-auto max-w-6xl space-y-24 px-4 py-12 md:space-y-36 md:px-6 md:py-20">
          {PRODUCTS.map((p, i) => (
            <article key={p.id} aria-labelledby={p.id} className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
              <div className={i % 2 ? "lg:order-2" : ""}>
                <Heading id={p.id} eyebrow={p.eyebrow} as="h3">
                  {p.title}
                </Heading>
                <p className="mt-4 text-[17px] leading-relaxed text-[#a3adbd]">{p.body}</p>
                <ul className="mt-6 space-y-3">
                  {p.points.map((t) => (
                    <li key={t} className="flex items-start gap-3 text-[15px] text-[#dbe2ec]">
                      <span aria-hidden className="lp-dot mt-[7px] bg-[#5fe0e4]" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <figure className={`relative ${i % 2 ? "lg:order-1" : ""}`}>
                <Shot src={p.src} alt={p.alt} />
                <StatCard {...p.cards[0]!} className={`absolute -top-6 max-sm:hidden ${i % 2 ? "-left-4" : "-right-4"}`} />
                <StatCard {...p.cards[1]!} className={`absolute -bottom-8 max-sm:hidden ${i % 2 ? "-right-4" : "-left-4"}`} />
                <figcaption className="mt-4 text-center text-[13px] text-[#a3adbd] sm:mt-14">Tangkapan layar dalam mode demo, angka dari data contoh.</figcaption>
              </figure>
            </article>
          ))}
        </section>

        {/* How it works: the board, dark. */}
        <section aria-labelledby="cara-kerja" className="px-4 py-16 md:px-6 md:py-24">
          <div className="mx-auto mb-12 max-w-6xl">
            <Heading id="cara-kerja" eyebrow="Cara kerja" center lead="Pesanan masuk dari setiap kanal, diproses di satu tempat, lalu keluar sebagai stok yang benar, label pengiriman, dan laporan laba.">
              Satu papan, <Hl>semua kanal</Hl>.
            </Heading>
          </div>
          <Board>
            <CoreChip />
          </Board>
        </section>

        {/* Features: every module, compact. */}
        <section aria-labelledby="fitur" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <Heading id="fitur" eyebrow="Fitur" lead="Setiap modul memakai data yang sama, jadi angka stok, pesanan, dan laporan tidak perlu disalin antar file.">
            Semua yang dikerjakan <Hl>tim seller</Hl> setiap hari.
          </Heading>
          <ul className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-4 bg-black p-6">
                <span aria-hidden className="lp-icon [&>svg]:size-[18px]">
                  {f.icon}
                </span>
                <div>
                  <h3 className="text-[17px] font-semibold text-white">{f.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-[#a3adbd]">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Who it is for. */}
        <section aria-labelledby="untuk-siapa" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <Heading id="untuk-siapa" eyebrow="Untuk siapa" lead="Setiap anggota tim membuka aplikasi yang sama, dengan menu sesuai perannya.">
            Satu aplikasi, <Hl>empat pekerjaan</Hl>.
          </Heading>
          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((r) => (
              <li key={r.role} className="lp-tile flex flex-col p-6">
                <h3 className="text-[22px] font-bold text-white">{r.role}</h3>
                <p className="mt-2 flex-1 text-[15px] leading-relaxed text-[#a3adbd]">{r.does}</p>
                <p className="lp-mono mt-5 border-t border-white/10 pt-3 text-[#cdd5e1]">{r.sees}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Getting started. */}
        <section aria-labelledby="mulai" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <Heading id="mulai" eyebrow="Cara mulai" lead="Tiga langkah pertama cukup sekali. Setelah itu yang tersisa adalah pekerjaan harian.">
            Dari toko terhubung <Hl>sampai paket dikirim</Hl>.
          </Heading>
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="lp-tile p-6">
                <span aria-hidden className="lp-mono text-[#5fe0e4]">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-3 text-[19px] font-semibold text-white">
                  <span className="sr-only">Langkah {i + 1}: </span>
                  {s.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#a3adbd]">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* FAQ. */}
        <section aria-labelledby="faq" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-16">
            <div className="lg:sticky lg:top-12 lg:self-start">
              <Heading id="faq" eyebrow="FAQ">
                Sebelum <Hl>mulai</Hl>
              </Heading>
            </div>
            <div className="divide-y divide-white/10 border-y border-white/10">
              {FAQ.map((f) => (
                <details key={f.q} className="group">
                  <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-4 text-[17px] font-semibold text-white hover:text-[#9cc0ff] [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown aria-hidden className="size-5 shrink-0 text-[#a3adbd] transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <p className="max-w-2xl pb-6 text-[15px] leading-relaxed text-[#a3adbd]">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA card. */}
        <section aria-labelledby="cta-title" className="relative isolate px-4 py-20 md:px-6 md:py-28">
          <div aria-hidden className="lp-aurora lp-aurora-low" />
          <div className="lp-cta mx-auto max-w-3xl px-6 py-12 text-center md:px-12 md:py-14">
            <h2 id="cta-title" className="text-[30px] leading-tight font-bold tracking-[-0.02em] text-white sm:text-[40px]">
              Antrean pesanan hari ini <Hl>sudah menunggu</Hl>.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-[16px] text-[#a3adbd]">Masuk dengan akun Drack Omni Anda. Belum punya akun? Hubungi kami.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/login" className="lp-btn lp-btn-glow min-h-12 px-7 text-[16px]">
                <LogIn aria-hidden className="size-4" />
                Masuk ke dashboard
              </Link>
              <Link href="/kebijakan-privasi#kontak" className="lp-btn min-h-12 px-7 text-[16px]">
                Hubungi kami
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-6">
          <div>
            <LandingBrand subtitle={false} />
            <p className="mt-2 text-[13px] text-[#a3adbd]">© {year} PT Drack Things Indonesia. ERP omnichannel untuk seller Shopee, TikTok Shop, dan Tokopedia.</p>
          </div>
          <nav aria-label="Tautan footer">
            <ul className="flex flex-wrap items-center gap-1 max-md:-ml-3">
              {NAV.map((n) => (
                <li key={n.href}>
                  <a href={n.href} className="lp-link">
                    {n.label}
                  </a>
                </li>
              ))}
              <li>
                <Link href="/login" className="lp-link">
                  Masuk
                </Link>
              </li>
              <li>
                <Link href="/kebijakan-privasi" className="lp-link">
                  Kebijakan Privasi
                </Link>
              </li>
              <li>
                <Link href="/syarat-layanan" className="lp-link">
                  Syarat Layanan
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
