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
  UserPlus,
  Bot,
  Clock,
  BadgeCheck,
  Package,
  CalendarClock,
  Ship,
  Gauge,
  Send,
  Factory,
  Barcode,
  Contact,
  TicketPercent,
  Tags,
  FileText,
  Wrench,
  Receipt,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BarcodeArt, ChartArt, ParcelsArt, ShelvesArt } from "./art";
import { Board, CoreChip } from "./board";
import { BoardLive } from "./board-live";
import { LandingBrand } from "./brand";
import { COPY, type Lang } from "./copy";
import { IndonesiaMap } from "./indonesia-map";
import { PixelWord } from "./pixel-word";
import { ScrollReveal } from "./scroll-reveal";
import { TiltTiles } from "./tilt-tiles";
import { FeatureTabs } from "./feature-tabs";

/*
 * The public landing page, rendered at / (Indonesian) and /en (English) from the same markup
 * with the copy in ./copy.ts. Always dark. Server component; the only client islands are the
 * motion controller (BoardLive) and the board readout.
 */

const FEATURE_ICONS = [ClipboardList, Printer, Undo2, Warehouse, ShoppingBasket, Link2, RefreshCw, ScanBarcode, ChartColumn, Users, FileSpreadsheet, Plug, Bot, Clock, BadgeCheck, Package, CalendarClock, Ship, Gauge, Send, Factory, Barcode, Contact, TicketPercent, Tags, FileText, Wrench, Receipt];
const ART = [ParcelsArt, BarcodeArt, ShelvesArt, ChartArt];
const SHOTS = ["/landing/dashboard.webp", "/landing/stok.webp", "/landing/laba.webp"];
const PRODUCT_IDS = ["produk-dashboard", "produk-stok", "produk-laba"];

type Title = { pre: string; hl: string; post: string };

/** Heading text in one colour: the owner asked for no highlighted words. */
function T({ t }: { t: Title }) {
  return <>{t.pre + t.hl + t.post}</>;
}

function Heading({ id, eyebrow, title, lead, center = false, as: As = "h2" }: { id: string; eyebrow?: string; title: Title; lead?: ReactNode; center?: boolean; as?: "h2" | "h3" }) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      {eyebrow && <p className={`lp-eyebrow ${center ? "justify-center" : ""}`}>{eyebrow}</p>}
      <As id={id} className="mt-3 scroll-mt-24 text-[32px] leading-[1.08] font-bold tracking-[-0.02em] text-white sm:text-[44px]">
        <T t={title} />
      </As>
      {lead && <p className="mt-4 text-[17px] leading-relaxed text-[#a3adbd]">{lead}</p>}
    </div>
  );
}

/** Real screenshot, floating on black with a soft blue under-glow. */
function Shot({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="lp-shot">
      <Image src={src} alt={alt} width={2160} height={1350} sizes="(min-width: 1024px) 760px, 100vw" loading="lazy" unoptimized className="block h-auto w-full rounded-[12px]" />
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

/** ID | EN switch: two links, the current one marked with aria-current. */
function LangSwitch({ lang, label }: { lang: Lang; label: string }) {
  const item = (code: Lang, href: string, text: string) => (
    <Link
      href={href}
      hrefLang={code}
      lang={code}
      aria-current={lang === code ? "page" : undefined}
      aria-label={code === "id" ? "Bahasa Indonesia" : "English"}
      className={`lp-lang-item ${lang === code ? "lp-lang-on" : ""}`}
    >
      {text}
    </Link>
  );
  return (
    <nav aria-label={label} className="lp-lang">
      {item("id", "/", "ID")}
      {item("en", "/en", "EN")}
    </nav>
  );
}

export function LandingPage({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const year = new Date().getFullYear();
  const nav = [
    { href: "#fitur", label: c.nav.features },
    { href: "#cara-kerja", label: c.nav.how },
    { href: "#faq", label: c.nav.faq },
  ];
  return (
    <div className="lp" lang={lang}>
      <a href="#konten" className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-white px-3 py-2 text-sm font-semibold text-black">
        {c.nav.skip}
      </a>

      <header className="absolute inset-x-0 top-0 z-40">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 md:px-6">
          <LandingBrand subtitle={false} compact />
          <div className="flex items-center gap-1.5 sm:gap-2">
            <nav aria-label={c.nav.pageNav}>
              <ul className="flex items-center gap-1 max-md:hidden">
                {nav.map((n) => (
                  <li key={n.href}>
                    <a href={n.href} className="lp-link">
                      {n.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <LangSwitch lang={lang} label={c.nav.langLabel} />
            <Link href="/login" className="lp-link min-h-11 max-sm:hidden">
              {c.nav.signIn}
            </Link>
            <Link href="/daftar" className="lp-btn lp-btn-glow min-h-11 px-4 sm:px-5">
              <UserPlus aria-hidden className="size-4" />
              {c.nav.signUp}
            </Link>
          </div>
        </div>
      </header>

      <ScrollReveal />
      <TiltTiles />
      <main id="konten">
        {/* Hero: aurora, the headline with a dot-matrix phrase, two pill actions. */}
        <BoardLive className="lp-hero relative isolate overflow-hidden">
          <div aria-hidden className="lp-aurora" />
          <section aria-labelledby="hero-title" className="mx-auto max-w-5xl px-4 pt-36 pb-20 text-center md:px-6 md:pt-48 md:pb-28">
            <h1 id="hero-title" className="text-[40px] leading-[1.04] font-bold tracking-[-0.025em] text-white sm:text-[56px] lg:text-[68px]">
              <span className="block">{c.hero.line1}</span>
              <PixelWord text={c.hero.pixel} className="mx-auto mt-2 block w-full max-w-[820px] sm:mt-3" />
            </h1>
            <p className="mx-auto mt-7 max-w-2xl text-[18px] leading-relaxed text-[#a3adbd]">{c.hero.lead}</p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link href="/daftar" className="lp-btn lp-btn-glow min-h-12 px-7 text-[16px]">
                {c.hero.primary}
              </Link>
              <a href="#fitur" className="lp-btn min-h-12 px-7 text-[16px]">
                {c.hero.secondary}
                <ArrowRight aria-hidden className="size-4" />
              </a>
            </div>
            <p className="mt-5 text-[15px] text-[#a3adbd]">
              <Link href="/login" className="lp-link">{c.hero.haveAccount}</Link>
            </p>
          </section>
        </BoardLive>

        {/* Map: who it is for, honestly. */}
        <section aria-labelledby="peta" className="relative mx-auto flex max-w-6xl flex-col-reverse gap-6 px-4 py-10 sm:block md:px-6 md:py-16">
          <IndonesiaMap className="mx-auto block w-full max-w-5xl opacity-75" />
          <div className="pointer-events-none grid place-items-center px-4 sm:absolute sm:inset-0">
            <div className="text-center">
              <h2 id="peta" className="lp-map-title text-[34px] leading-tight font-bold tracking-[-0.02em] text-white sm:text-[56px]">
                {c.map.title}
              </h2>
              <p className="lp-eyebrow mt-3 justify-center">{c.map.caption}</p>
            </div>
          </div>
        </section>

        {/* Advantages: four dark tiles with monochrome illustrations. */}
        <section aria-labelledby="keunggulan" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <h2 id="keunggulan" className="mx-auto max-w-2xl text-center text-[18px] leading-relaxed text-[#a3adbd]">
            {c.intro}
          </h2>
          <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {c.advantages.map((a, i) => {
              const Art = ART[i]!;
              return (
                <li key={a.title} className="lp-rv flex">
                  <div className="lp-tile lp-adv flex w-full flex-col items-center px-3 pt-5 pb-5 text-center sm:px-5 sm:pt-6 sm:pb-6">
                    <div className="lp-adv-art w-full max-w-[220px]">
                      <Art />
                    </div>
                    <h3 className="mt-3 text-[18px] font-semibold text-white sm:mt-4 sm:text-[20px]">{a.title}</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-[#a3adbd] sm:text-[15px]">{a.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Product: real screenshots floating, with stat cards from the demo data. */}
        <section aria-label={c.productsLabel} className="mx-auto max-w-6xl space-y-24 px-4 py-12 md:space-y-36 md:px-6 md:py-20">
          {c.products.map((p, i) => (
            <article key={PRODUCT_IDS[i]} aria-labelledby={PRODUCT_IDS[i]} className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
              <div className={`lp-rv ${i % 2 ? "lg:order-2" : ""}`}>
                <Heading id={PRODUCT_IDS[i]!} eyebrow={p.eyebrow} title={p.title} as="h3" />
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
              <figure className={`lp-rv lp-rv-zoom ${i % 2 ? "lg:order-1" : ""}`}>
                <div className="relative">
                  <Shot src={SHOTS[i]!} alt={p.alt} />
                  <StatCard {...p.cards[0]} className={`absolute -top-6 max-sm:hidden ${i % 2 ? "-left-4" : "-right-4"}`} />
                  <StatCard {...p.cards[1]} className={`absolute -bottom-8 max-sm:hidden ${i % 2 ? "-right-4" : "-left-4"}`} />
                </div>
                <figcaption className={`mt-4 text-[13px] text-[#a3adbd] sm:mt-12 ${i % 2 ? "sm:text-left" : "sm:text-right"}`}>{c.shotCaption}</figcaption>
              </figure>
            </article>
          ))}
        </section>

        {/* How it works: the board, dark. */}
        <section aria-labelledby="cara-kerja" className="px-4 py-16 md:px-6 md:py-24">
          <div className="mx-auto mb-12 max-w-6xl">
            <Heading id="cara-kerja" eyebrow={c.how.eyebrow} title={c.how.title} lead={c.how.lead} center />
          </div>
          <div className="lp-rv lp-rv-zoom">
            <Board copy={c.board}>
              <CoreChip copy={c.board} />
            </Board>
          </div>
        </section>

        {/* Features: every module, compact. */}
        <section aria-labelledby="fitur" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <Heading id="fitur" eyebrow={c.features.eyebrow} title={c.features.title} lead={c.features.lead} />
          <FeatureTabs labels={c.features.groups.map((g) => g.label)} label={c.features.tabsLabel}>
            {c.features.groups.map((g) => (
              <div key={g.label}>
                <p className="text-[16px] text-[#a3adbd]">{g.lead}</p>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {g.items.map((i) => {
                    const f = c.features.items[i]!;
                    const Icon = FEATURE_ICONS[i]!;
                    return (
                      <li key={f.title} className="lp-feature flex gap-4 rounded-2xl border border-white/10 bg-[#0a0d13] p-6">
                        <span aria-hidden className="lp-icon">
                          <Icon className="size-[18px]" />
                        </span>
                        <div>
                          <h3 className="text-[17px] font-semibold text-white">{f.title}</h3>
                          <p className="mt-1 text-[15px] leading-relaxed text-[#a3adbd]">{f.body}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </FeatureTabs>
        </section>

        {/* Who it is for. */}
        <section aria-labelledby="untuk-siapa" className="mx-auto max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <Heading id="untuk-siapa" eyebrow={c.roles.eyebrow} title={c.roles.title} lead={c.roles.lead} />
          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {c.roles.items.map((r) => (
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
          <Heading id="mulai" eyebrow={c.steps.eyebrow} title={c.steps.title} lead={c.steps.lead} />
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {c.steps.items.map((s, i) => (
              <li key={s.title} className="lp-tile p-6">
                <span aria-hidden className="lp-mono text-[#5fe0e4]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-3 text-[19px] font-semibold text-white">
                  <span className="sr-only">
                    {c.steps.stepLabel} {i + 1}:{" "}
                  </span>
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
              <Heading id="faq" eyebrow={c.faq.eyebrow} title={c.faq.title} />
            </div>
            <div className="divide-y divide-white/10 border-y border-white/10">
              {c.faq.items.map((f) => (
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
          <div className="lp-cta lp-rv mx-auto max-w-3xl px-6 py-12 text-center md:px-12 md:py-14">
            <h2 id="cta-title" className="text-[30px] leading-tight font-bold tracking-[-0.02em] text-white sm:text-[40px]">
              <T t={c.cta.title} />
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-[16px] text-[#a3adbd]">{c.cta.lead}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/daftar" className="lp-btn lp-btn-glow min-h-12 px-7 text-[16px]">
                <UserPlus aria-hidden className="size-4" />
                {c.cta.primary}
              </Link>
              <Link href="/login" className="lp-btn min-h-12 px-7 text-[16px]">
                <LogIn aria-hidden className="size-4" />
                {c.nav.signIn}
              </Link>
              <Link href="/kebijakan-privasi#kontak" className="lp-btn min-h-12 px-7 text-[16px]">
                {c.cta.contact}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-6">
          <div>
            <LandingBrand subtitle={false} />
            <p className="mt-2 text-[13px] text-[#a3adbd]">
              © {year} PT Drack Things Indonesia. {c.footer.tagline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
            <nav aria-label={c.nav.footerNav}>
              <ul className="flex flex-wrap items-center gap-1 max-md:-ml-3">
                {nav.map((n) => (
                  <li key={n.href}>
                    <a href={n.href} className="lp-link">
                      {n.label}
                    </a>
                  </li>
                ))}
                <li>
                  <Link href="/login" className="lp-link">
                    {c.nav.signIn}
                  </Link>
                </li>
                <li>
                  <Link href="/daftar" className="lp-link">
                    {c.nav.signUp}
                  </Link>
                </li>
                <li>
                  <Link href="/kebijakan-privasi" className="lp-link" hrefLang="id">
                    {c.footer.privacy}
                  </Link>
                </li>
                <li>
                  <Link href="/syarat-layanan" className="lp-link" hrefLang="id">
                    {c.footer.terms}
                  </Link>
                </li>
              </ul>
            </nav>
            <LangSwitch lang={lang} label={c.nav.langLabel} />
          </div>
        </div>
      </footer>
    </div>
  );
}
