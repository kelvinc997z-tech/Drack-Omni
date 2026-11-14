import { ChevronDown, ClipboardList, FileSpreadsheet, LogIn, Printer, RefreshCw, ShoppingBag, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LandingBrand } from "@/components/landing/brand";
import { MappingMock, MockCaption, OrdersMock, OversellMock, PickingMock, ReportMock, StatusFlowMock, StockSyncMock } from "@/components/landing/mocks";
import { ThemeToggle } from "@/components/theme-toggle";

const TITLE = "Drack Omni: pesanan dan stok Shopee, TikTok Shop & Tokopedia dalam satu dashboard";
const DESCRIPTION =
  "ERP omnichannel untuk seller marketplace Indonesia. Pesanan dari semua toko dalam satu antrean, stok multi-gudang yang tersinkron otomatis ke setiap listing, label pengiriman, picking list, dan laporan laba per toko.";

export const metadata: Metadata = {
  metadataBase: new URL("https://seller.drack.site"),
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
  },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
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

function SectionHeading({ id, title, lead }: { id?: string; title: ReactNode; lead?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="scroll-mt-24 text-2xl leading-tight font-semibold tracking-tight sm:text-[30px]">
        {title}
      </h2>
      {lead && <p className="mt-3 text-base leading-relaxed text-muted">{lead}</p>}
    </div>
  );
}

function FeatureText({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="flex items-start gap-2.5 text-lg leading-8 font-semibold tracking-tight">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary [&>svg]:size-4">
          {icon}
        </span>
        {title}
      </h3>
      <div className="mt-2.5 space-y-3 text-[15px] leading-relaxed text-muted">{children}</div>
    </div>
  );
}

const STEPS: { title: string; body: string }[] = [
  {
    title: "Hubungkan toko",
    body: "Masuk ke seller center lewat halaman otorisasi resmi marketplace, lalu izinkan Drack Omni membaca pesanan dan mengubah stok. Satu marketplace bisa punya lebih dari satu toko.",
  },
  {
    title: "Petakan listing ke master SKU",
    body: "Setiap listing dihubungkan ke satu SKU di katalog Anda. Listing yang belum dipetakan ditandai merah dan tidak ikut sinkron stok sampai dipetakan.",
  },
  {
    title: "Isi stok gudang dan buffer",
    body: "Masukkan stok awal per gudang, lalu tentukan berapa persen stok tersedia yang dikirim ke marketplace.",
  },
  {
    title: "Proses pesanan harian",
    body: "Tarik pesanan, pilih gudang, atur pengiriman, cetak label dan picking list. Stok fisik berkurang saat paket diserahkan ke kurir.",
  },
];

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "Marketplace apa saja yang didukung?",
    a: (
      <>
        Shopee, TikTok Shop, dan Tokopedia. Shopee terhubung lewat Shopee Open Platform. TikTok Shop dan Tokopedia terhubung lewat TikTok Shop Partner Center, karena toko Tokopedia
        sekarang dikelola lewat sistem TikTok Shop. Lazada, Blibli, dan marketplace lain belum didukung.
      </>
    ),
  },
  {
    q: "Apakah saya harus memberikan password seller center?",
    a: "Tidak. Anda masuk sendiri di halaman otorisasi milik marketplace, lalu marketplace memberi Drack Omni akses ke toko tersebut. Password seller center tidak pernah diketik di Drack Omni.",
  },
  {
    q: "Kapan stok di marketplace berubah?",
    a: "Setiap kali ada pesanan dibayar, pesanan dikirim, pesanan dibatalkan, atau stok gudang disesuaikan. Drack Omni menghitung ulang stok tersedia untuk SKU itu dan mengirimnya ke semua listing yang terhubung. Sinkron otomatis bisa dimatikan per toko kalau Anda ingin mengatur stok satu toko secara manual.",
  },
  {
    q: "Apa gunanya buffer stok?",
    a: "Buffer menyisakan sebagian stok agar tidak dijual dobel saat beberapa pesanan masuk hampir bersamaan dari marketplace yang berbeda. Dengan buffer 90%, stok tersedia 34 dikirim sebagai 30 ke setiap listing. Kalau Anda tidak butuh cadangan, atur ke 100%.",
  },
  {
    q: "Bagaimana dengan keamanan data?",
    a: "Halaman aplikasi hanya bisa dibuka setelah login. Password akun Drack Omni disimpan dalam bentuk hash (scrypt), bukan teks asli, dan sesi login ditandatangani agar tidak bisa dipalsukan. Akses ke toko memakai izin resmi marketplace, bukan password seller center.",
  },
  {
    q: "Bisakah saya mencoba dulu?",
    a: "Pendaftaran mandiri belum dibuka. Akun dibuat oleh pengelola Drack Omni untuk setiap seller. Kalau Anda sudah punya akun, masuk lewat tombol Masuk di halaman ini.",
  },
  {
    q: "Bisakah data dibawa keluar?",
    a: "Bisa. Laporan penjualan per toko dan per produk bisa diekspor ke CSV untuk dibuka di Excel atau Google Sheets.",
  },
];

export default function LandingPage() {
  const year = new Date().getFullYear();
  return (
    <>
      <a href="#konten" className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-surface px-3 py-2 text-sm font-medium shadow-lg">
        Lewati ke konten
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-surface">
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
        {/* Hero: value proposition left-aligned, the real order screen underneath as the proof. */}
        <section aria-labelledby="hero-title" className="overflow-hidden">
          <div className="mx-auto max-w-6xl px-4 pt-12 pb-14 md:px-6 md:pt-20 md:pb-20">
            <div className="max-w-3xl">
              <h1 id="hero-title" className="text-[32px] leading-[1.12] font-semibold tracking-tight sm:text-[42px] lg:text-[50px]">
                Semua pesanan Shopee, TikTok Shop, dan Tokopedia dalam satu antrean. Stoknya ikut benar.
              </h1>
              <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-muted">
                Drack Omni menarik pesanan dari semua toko Anda, mengambil stok dari gudang yang sama, lalu mengirim angka stok terbaru ke setiap listing. Admin cukup membuka satu
                halaman untuk atur pengiriman, cetak label, dan picking list.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <LoginButton className="min-h-12 px-5 text-[15px] md:min-h-11 md:px-5" />
                <a href="#fitur" className="btn min-h-12 px-5 text-[15px] md:min-h-11 md:px-5">
                  Lihat fitur
                </a>
              </div>
            </div>

            <figure className="mt-12 md:mt-16">
              <OrdersMock />
              <MockCaption>
                Halaman Pesanan di Drack Omni: pesanan dari tiga marketplace dalam satu daftar, dua pesanan dipilih untuk diproses sekaligus. Data contoh dari mode demo.
              </MockCaption>
            </figure>
          </div>
        </section>

        {/* Problem: told through one SKU, the last unit, sold on one channel and still live on two. */}
        <section aria-labelledby="masalah" className="border-y border-border bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:px-6 md:py-20 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
            <div>
              <SectionHeading id="masalah" title="Tiga seller center, satu gudang" />
              <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-muted">
                <p>
                  <strong className="font-semibold text-fg">Pesanan tersebar di tiga tempat.</strong> Untuk tahu apa yang harus dikirim hari ini, admin membuka Shopee Seller
                  Centre, TikTok Shop Seller Center, dan Tokopedia Seller satu per satu, lalu menyalin daftarnya.
                </p>
                <p>
                  <strong className="font-semibold text-fg">Stok diubah dengan tangan.</strong> Kaos terjual di TikTok Shop, tapi stok di Shopee dan Tokopedia tetap angka lama
                  sampai ada yang sempat mengubahnya.
                </p>
                <p>
                  <strong className="font-semibold text-fg">Oversell berakhir dengan pembatalan.</strong> Pembeli sudah membayar barang yang ternyata habis. Pesanan dibatalkan oleh
                  penjual dan tercatat di performa toko.
                </p>
              </div>
            </div>
            <figure className="lg:pt-2">
              <OversellMock />
              <MockCaption>Unit terakhir terjual di TikTok Shop, tapi listing di Shopee dan Tokopedia masih menampilkan stok 1.</MockCaption>
            </figure>
          </div>
        </section>

        {/* Features: stock sync is the flagship (full split), the rest get their own visual at smaller size. */}
        <section aria-labelledby="fitur">
          <div className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
            <SectionHeading
              id="fitur"
              title="Satu angka stok untuk semua toko"
              lead="Drack Omni memegang stok di gudang Anda sebagai sumber angka. Marketplace hanya menerima hasilnya."
            />

            <div className="mt-12 grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
              <FeatureText icon={<RefreshCw />} title="Sinkron stok otomatis ke semua listing">
                <p>
                  Setiap pesanan dibayar, dikirim, atau dibatalkan, dan setiap kali stok gudang diubah, Drack Omni menghitung ulang stok tersedia lalu mengirimnya ke semua listing
                  yang terhubung ke SKU tersebut.
                </p>
                <p>Stok dicatat per gudang: fisik, dipesan, dan tersedia. Barang masuk, stock opname, dan transfer antar gudang masuk ke log mutasi, jadi selisih bisa dilacak.</p>
                <p>Buffer persen menyisakan cadangan untuk pesanan yang masuk hampir bersamaan. Sinkron otomatis bisa dimatikan per toko.</p>
              </FeatureText>
              <figure>
                <StockSyncMock />
                <MockCaption>Perhitungan stok yang dikirim ke marketplace untuk satu SKU dengan buffer 90%.</MockCaption>
              </figure>
            </div>

            <div className="mt-20 border-t border-border pt-14">
              <div className="max-w-3xl">
                <FeatureText icon={<ShoppingBag />} title="Pesanan terpusat, diproses sekaligus">
                  <p>
                    Satu daftar untuk semua toko, dengan tab per status. Cari berdasarkan nomor pesanan, nomor resi, nama pembeli, atau SKU. Centang beberapa pesanan lalu atur
                    pengiriman, serahkan ke kurir, atau batalkan dalam satu langkah.
                  </p>
                  <p>Status di Drack Omni mengikuti alur pengiriman, dengan warna yang sama di semua halaman:</p>
                  <StatusFlowMock />
                </FeatureText>
              </div>
              <div className="mt-14 grid gap-12 md:grid-cols-2 md:gap-8 lg:gap-14">
                <div>
                  <FeatureText icon={<Store />} title="Mapping SKU">
                    <p>Satu master SKU bisa dipakai banyak listing di banyak toko, walau judulnya berbeda di tiap marketplace.</p>
                  </FeatureText>
                  <figure className="mt-5">
                    <MappingMock />
                    <MockCaption>Listing Tokopedia belum dipetakan, jadi stoknya belum ikut sinkron.</MockCaption>
                  </figure>
                </div>
                <div>
                  <FeatureText icon={<Printer />} title="Label & picking list">
                    <p>
                      Cetak label pengiriman dari pesanan yang dipilih. Picking list menjumlahkan qty per gudang dan SKU, jadi barang yang sama dari beberapa pesanan cukup diambil
                      sekali.
                    </p>
                  </FeatureText>
                  <figure className="mt-5">
                    <PickingMock />
                    <MockCaption>Picking list untuk tiga pesanan dari dua gudang.</MockCaption>
                  </figure>
                </div>
              </div>
            </div>

            <div className="mt-20 grid items-center gap-10 border-t border-border pt-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-14">
              <figure className="lg:order-1">
                <ReportMock />
                <MockCaption>Laporan per toko. Laba kotor = omzet dikurangi biaya platform dan HPP. Angka contoh dari mode demo.</MockCaption>
              </figure>
              <div className="lg:order-2">
                <FeatureText icon={<FileSpreadsheet />} title="Dashboard dan laporan laba">
                  <p>
                    Dashboard menampilkan omzet hari ini dan 30 hari, grafik omzet harian per channel, produk terlaris, stok yang menipis, dan jumlah pesanan yang perlu diproses.
                  </p>
                  <p>Laporan menghitung omzet, biaya platform, HPP, dan laba kotor per toko dan per produk untuk rentang tanggal yang Anda pilih. Semua bisa diekspor ke CSV.</p>
                </FeatureText>
              </div>
            </div>
          </div>
        </section>

        {/* How it works: the real setup order, four steps, numbered because order matters. */}
        <section aria-labelledby="cara-kerja" className="border-y border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-20">
            <SectionHeading
              id="cara-kerja"
              title="Dari toko terhubung sampai paket dikirim"
              lead="Tiga langkah pertama cukup dilakukan sekali. Setelah itu yang tersisa adalah pekerjaan harian."
            />
            <ol className="mt-10 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className={`border-t-2 pt-4 ${i === STEPS.length - 1 ? "border-primary" : "border-border-strong/50"}`}>
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-muted tabular-nums">{i + 1}</span>
                    <h3 className="text-base font-semibold">{s.title}</h3>
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.body}</p>
                  {i === STEPS.length - 1 && (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                      <ClipboardList aria-hidden className="size-3.5" />
                      Diulang setiap hari
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* FAQ: heading sticks beside the questions on wide screens. Native <details>, no JS. */}
        <section aria-labelledby="faq">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:px-6 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-14">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <SectionHeading id="faq" title="Pertanyaan yang sering muncul" />
            </div>
            <div className="divide-y divide-border border-y border-border">
              {FAQ.map((f) => (
                <details key={f.q} className="group">
                  <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 text-base font-medium hover:text-primary [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" />
                  </summary>
                  <div className="max-w-2xl pb-5 text-[15px] leading-relaxed text-muted">{f.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA: for people who already have an account, since sign-up is not open yet. */}
        <section aria-labelledby="cta-title" className="px-4 pb-16 md:px-6 md:pb-24">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-xl bg-primary-soft px-6 py-10 sm:px-10 md:flex-row md:items-center md:justify-between md:py-12">
            <div className="max-w-xl">
              <h2 id="cta-title" className="text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-[28px]">
                Antrean pesanan hari ini menunggu di dashboard
              </h2>
              <p className="mt-2 text-[15px] text-neutral-strong">Masuk dengan akun Drack Omni Anda untuk melanjutkan.</p>
            </div>
            <LoginButton className="min-h-12 shrink-0 px-6 text-[15px] md:min-h-11" />
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:flex-row md:items-center md:justify-between md:px-6">
          <div>
            <LandingBrand subtitle={false} />
            <p className="mt-1 text-xs text-muted">© {year} Drack Omni. ERP omnichannel untuk seller Shopee, TikTok Shop, dan Tokopedia.</p>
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
              </ul>
            </nav>
            <ThemeToggle className="w-full sm:w-64" />
          </div>
        </div>
      </footer>
    </>
  );
}
