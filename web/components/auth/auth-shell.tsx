import Link from "next/link";
import { LogoMark } from "@/components/logo";

const POINTS = [
  "Pesanan Shopee, TikTok Shop dan Tokopedia dalam satu antrean",
  "Stok per SKU dijumlah dari semua gudang, lalu dikirim ke setiap listing",
  "Atur pengiriman, cetak label dan picking list untuk banyak pesanan sekaligus",
];

/** Layout of the public account screens (login, registration, password reset): navy column + one form tile. */
export function AuthShell({ title, subtitle, eyebrow, children, footer, tab }: { title: string; subtitle?: React.ReactNode; eyebrow?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; tab?: "login" | "register" }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-hidden className="accent-gradient hidden flex-col justify-between p-10 text-white lg:flex xl:p-14">
        <p className="flex items-center gap-3 font-serif text-xl font-semibold tracking-tight"><span className="rounded-[12px] ring-1 ring-white/30"><LogoMark size={40} /></span>Drack Omni</p>
        <div>
          <p className="max-w-md font-serif text-[32px] leading-[1.2] font-semibold tracking-[-0.01em]">Back-office untuk seller Shopee, TikTok Shop dan Tokopedia.</p>
          <ul className="mt-8 max-w-md divide-y divide-white/20 border-y border-white/20">
            {POINTS.map((text) => (
              <li key={text} className="py-3 text-[15px] text-[#dbe6ff]">
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-5 text-[14px] text-[#dbe6ff]">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-ch-shopee" />Shopee</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-white" />TikTok Shop</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-ch-tokopedia" />Tokopedia</span>
        </div>
      </section>

      <div className="grid place-items-center px-4 py-12">
        <div className="w-full max-w-[440px]">
          <Link href="/" className="mb-6 flex min-h-11 w-fit items-center gap-2.5 font-serif text-xl font-semibold tracking-tight lg:hidden">
            <LogoMark size={36} />
            Drack Omni
          </Link>
          <div className="tile p-6 md:p-8">
            {tab && <AuthTabs current={tab} />}
            {eyebrow}
            <h1 className="font-serif text-[30px] leading-[1.1] font-bold tracking-[-0.015em]">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
            {children}
          </div>
          {footer}
          <p className="mt-4 px-1 text-sm text-muted">
            <Link href="/" className="inline-flex min-h-11 items-center hover:text-fg hover:underline">Kembali ke beranda</Link>
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 px-1 text-xs text-muted">
            <span>© {new Date().getFullYear()} PT Drack Things Indonesia</span>
            <Link href="/kebijakan-privasi" className="inline-flex min-h-11 items-center hover:text-fg hover:underline">Kebijakan Privasi</Link>
            <Link href="/syarat-layanan" className="inline-flex min-h-11 items-center hover:text-fg hover:underline">Syarat Layanan</Link>
          </p>
        </div>
      </div>
    </main>
  );
}

/** Step indicator "Langkah 2 dari 3", passed as `eyebrow`. */
export function StepLabel({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <p className="eyebrow mb-2">
      Langkah {step} dari {total} · {label}
    </p>
  );
}

/** Masuk | Daftar switch at the top of the login and registration cards. */
function AuthTabs({ current }: { current: "login" | "register" }) {
  const items = [
    { key: "login", href: "/login", label: "Masuk" },
    { key: "register", href: "/daftar", label: "Daftar" },
  ] as const;
  return (
    <nav aria-label="Masuk atau daftar" className="mb-6">
      <ul className="seg grid w-full grid-cols-2">
        {items.map((it) => (
          <li key={it.key} className="flex">
            <Link href={it.href} aria-current={current === it.key ? "page" : undefined} className="seg-item w-full justify-center text-[15px]">
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
