import { ChartColumn, ChevronDown, Link2, ListChecks, LogIn, Printer, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LandingBrand } from "@/components/landing/brand";
import { MappingMock, MockCaption, OversellMock, PickingMock, StatusFlowMock, StockSyncMock } from "@/components/landing/mocks";
import { ThemeToggle } from "@/components/theme-toggle";

const TITLE = "Drack Omni: pesanan dan stok Shopee, TikTok Shop & Tokopedia dalam satu dashboard";
const DESCRIPTION =
  "ERP omnichannel untuk seller marketplace Indonesia. Pesanan dari semua toko dalam satu antrean, stok multi-gudang yang tersinkron otomatis ke setiap listing, label pengiriman, picking list, dan laporan laba per toko.";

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
  },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
};

const NAV = [
  { href: "#fitur", label: "Fitur" },
  { href: "#cara-kerja", label: "Penyiapan" },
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
      <h2 id={id} className="scroll-mt-24 font-serif text-[26px] leading-tight font-semibold tracking-[-0.01em] sm:text-[32px]">
        {title}
      </h2>
      {lead && <p className="mt-3 text-base leading-relaxed text-muted">{lead}</p>}
    </div>
  );
}

function FeatureText({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-3">
        {icon && (
          <span aria-hidden className="chip [&>svg]:size-[18px]">
            {icon}
          </span>
        )}
        <h3 className="font-serif text-xl leading-snug font-semibold tracking-[-0.005em]">{title}</h3>
      </div>
      <div className="mt-2.5 space-y-3 text-[15px] leading-relaxed text-muted">{children}</div>
    </div>
  );
}

/** Real screenshot of the app in demo mode, in a raised soft frame with a hairline around the image. */
function Screenshot({ src, alt, priority = false }: { src: string; alt: string; priority?: boolean }) {
  return (
    <div className="soft rounded-xl p-2 sm:p-3">
      <div className="overflow-hidden rounded-[14px] border border-border-strong/40 bg-white shadow-[var(--shadow-inset-sm)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- static file, no optimizer on Workers */}
      <img src={src} alt={alt} width={1440} height={900} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" className="block h-auto w-full" />
      </div>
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
    q: "Bagaimana password dan sesi login disimpan?",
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
        {/* Hero: value proposition left-aligned, the real order screen underneath as the proof. */}
        <section aria-labelledby="hero-title" className="overflow-hidden">
          <div className="mx-auto max-w-6xl px-4 pt-12 pb-14 md:px-6 md:pt-20 md:pb-20">
            <div className="max-w-3xl">
              <h1 id="hero-title" className="font-serif text-[34px] leading-[1.06] font-bold tracking-[-0.02em] sm:text-[46px] lg:text-[56px]">
                Semua pesanan Shopee, TikTok Shop, dan Tokopedia dalam satu antrean. Stoknya ikut benar.
              </h1>
              <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-muted">
                Drack Omni menarik pesanan dari semua toko Anda, mengambil stok dari gudang yang sama, lalu mengirim angka stok terbaru ke setiap listing. Admin cukup membuka satu
                halaman untuk atur pengiriman, cetak label, dan picking list.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <LoginButton className="min-h-12 px-5 text-[15px] md:min-h-11 md:px-5" />
                <a href="#fitur" className="btn min-h-12 px-5 text-[15px] md:min-h-11 md:px-5">
                  Lihat cara kerjanya
                </a>
              </div>
            </div>

            <figure className="mt-12 md:mt-16">
              <Screenshot priority src="/landing/pesanan.png" alt="Halaman Pesanan Drack Omni dengan data demo: tab status dengan jumlah pesanan, filter toko, dan tabel pesanan Shopee, TikTok Shop dan pesanan manual berstatus Perlu Diproses." />
              <MockCaption>Halaman Pesanan, tab Perlu Diproses. Tangkapan layar aplikasi dalam mode demo, berisi data contoh.</MockCaption>
            </figure>
          </div>
        </section>

        {/* Problem: told through one SKU, the last unit, sold on one channel and still live on two. */}
        <section aria-labelledby="masalah" className="mx-auto max-w-6xl px-4 md:px-6">
          <div className="tile grid grid-cols-1 gap-10 px-5 py-10 md:p-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16 lg:p-12">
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

            {/* Bento: the flagship feature spans the full width, the rest sit in tiles sized by weight */}
            <div className="bento mt-12">
            <div className="tile grid grid-cols-1 items-start gap-8 md:col-span-6 md:p-8 lg:col-span-12 lg:grid-cols-2 lg:gap-14 lg:p-10">
              <FeatureText title="Sinkron stok otomatis ke semua listing" icon={<RefreshCw />}>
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

              <div className="tile md:col-span-6 md:p-8 lg:col-span-12">
              <div className="max-w-3xl">
                <FeatureText title="Pesanan terpusat, diproses sekaligus" icon={<ListChecks />}>
                  <p>
                    Satu daftar untuk semua toko, dengan tab per status. Cari berdasarkan nomor pesanan, nomor resi, nama pembeli, atau SKU. Centang beberapa pesanan lalu atur
                    pengiriman, serahkan ke kurir, atau batalkan dalam satu langkah.
                  </p>
                  <p>Status di Drack Omni mengikuti alur pengiriman, dengan warna yang sama di semua halaman:</p>
                  <StatusFlowMock />
                </FeatureText>
              </div>
              </div>
                <div className="tile md:col-span-3 md:p-8 lg:col-span-6">
                  <FeatureText title="Mapping SKU" icon={<Link2 />}>
                    <p>Satu master SKU bisa dipakai banyak listing di banyak toko, walau judulnya berbeda di tiap marketplace.</p>
                  </FeatureText>
                  <figure className="mt-5">
                    <MappingMock />
                    <MockCaption>Listing Tokopedia belum dipetakan, jadi stoknya belum ikut sinkron.</MockCaption>
                  </figure>
                </div>
                <div className="tile md:col-span-3 md:p-8 lg:col-span-6">
                  <FeatureText title="Label & picking list" icon={<Printer />}>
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

            <div className="tile grid grid-cols-1 items-center gap-8 md:col-span-6 md:p-8 lg:col-span-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-14 lg:p-10">
              <figure className="lg:order-1">
                <Screenshot src="/landing/dashboard.png" alt="Dashboard Drack Omni dengan data demo: baris angka omzet, laba kotor dan pesanan 30 hari, antrian kerja, dan grafik omzet harian." />
                <MockCaption>Dashboard dalam mode demo. Laba kotor = omzet dikurangi biaya platform dan HPP. Angka berasal dari data contoh.</MockCaption>
              </figure>
              <div className="lg:order-2">
                <FeatureText title="Dashboard dan laporan laba" icon={<ChartColumn />}>
                  <p>
                    Dashboard menampilkan omzet hari ini dan 30 hari, grafik omzet harian per channel, produk terlaris, stok yang menipis, dan jumlah pesanan yang perlu diproses.
                  </p>
                  <p>Laporan menghitung omzet, biaya platform, HPP, dan laba kotor per toko dan per produk untuk rentang tanggal yang Anda pilih. Semua bisa diekspor ke CSV.</p>
                </FeatureText>
              </div>
            </div>
            </div>
          </div>
        </section>

        {/* How it works: the real setup order, four steps, numbered because order matters. */}
        <section aria-labelledby="cara-kerja">
          <div className="mx-auto max-w-6xl px-4 pb-16 md:px-6 md:pb-20">
            <SectionHeading
              id="cara-kerja"
              title="Dari toko terhubung sampai paket dikirim"
              lead="Tiga langkah pertama cukup dilakukan sekali. Setelah itu yang tersisa adalah pekerjaan harian."
            />
            <ol className="mt-10 grid gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className={`tile ${i === STEPS.length - 1 ? "tile-accent" : ""}`}>
                  <div className="flex items-baseline gap-2">
                    <span className="font-serif text-lg font-semibold text-muted tabular-nums">{i + 1}.</span>
                    <h3 className="text-base font-semibold">{s.title}</h3>
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.body}</p>
                  {i === STEPS.length - 1 && (
                    <p className="mt-3 text-xs font-semibold text-primary">Diulang setiap hari</p>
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
            <div className="tile divide-y divide-border py-1 md:py-2">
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
        <section aria-labelledby="cta-title" className="mx-auto max-w-6xl px-4 pb-16 md:px-6 md:pb-24">
          <div className="tile flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between md:p-8">
            <div className="max-w-xl">
              <h2 id="cta-title" className="font-serif text-2xl leading-tight font-semibold tracking-[-0.01em] text-fg sm:text-[28px]">
                Antrean pesanan hari ini menunggu di dashboard
              </h2>
              <p className="mt-2 text-[15px] text-muted">Masuk dengan akun Drack Omni Anda untuk melanjutkan.</p>
            </div>
            <LoginButton className="min-h-12 shrink-0 px-6 text-[15px] md:min-h-11" />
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
