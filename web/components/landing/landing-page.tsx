import {
  ArrowRight,
  BadgeCheck,
  Barcode,
  Bot,
  CalendarClock,
  ChartColumn,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Contact,
  Factory,
  FileSpreadsheet,
  FileText,
  Gauge,
  Link2,
  LogIn,
  Package,
  Plug,
  Printer,
  Receipt,
  RefreshCw,
  ScanBarcode,
  Send,
  Ship,
  ShoppingBasket,
  Tags,
  TicketPercent,
  Undo2,
  UserPlus,
  Users,
  Warehouse,
  Wrench,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BoardLive } from "./board-live";
import { LandingBrand } from "./brand";
import { COPY, type Lang } from "./copy";
import { FeatureTabs } from "./feature-tabs";
import { PixelWord } from "./pixel-word";
import { ScrollReveal } from "./scroll-reveal";

/*
 * The public landing page, rendered at / (Indonesian) and /en (English) from the same markup
 * with the copy in ./copy.ts. Always dark. Short by design: hero with the real web and Android
 * app, the manual-vs-Drack strip, the daily flow in four screenshots, features in tabs, the AI
 * Agent, the phone app, a short FAQ and the call to action. Server component; client islands
 * are the motion controller (BoardLive), scroll reveal and the feature tabs.
 */

const FEATURE_ICONS = [ClipboardList, Printer, Undo2, Warehouse, ShoppingBasket, Link2, RefreshCw, ScanBarcode, ChartColumn, Users, FileSpreadsheet, Plug, Bot, Clock, BadgeCheck, Package, CalendarClock, Ship, Gauge, Send, Factory, Barcode, Contact, TicketPercent, Tags, FileText, Wrench, Receipt];
const FLOW_SHOTS: { src: string; w: number; h: number }[] = [
  { src: "/landing/pesanan.webp", w: 2880, h: 1800 },
  { src: "/landing/packing.webp", w: 2880, h: 1560 },
  { src: "/landing/stok.webp", w: 2880, h: 1800 },
  { src: "/landing/laba.webp", w: 2880, h: 1800 },
];

type Title = { pre: string; hl: string; post: string };

/** Heading text in one colour: the owner asked for no highlighted words. */
function T({ t }: { t: Title }) {
  return <>{t.pre + t.hl + t.post}</>;
}

function Heading({ id, eyebrow, title, lead, center = false }: { id: string; eyebrow?: string; title: Title; lead?: ReactNode; center?: boolean }) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      {eyebrow && <p className={`lp-eyebrow ${center ? "justify-center" : ""}`}>{eyebrow}</p>}
      <h2 id={id} className="mt-3 scroll-mt-24 text-[30px] leading-[1.08] font-bold tracking-[-0.02em] text-white sm:text-[42px]">
        <T t={title} />
      </h2>
      {lead && <p className="mt-4 text-[17px] leading-relaxed text-[#a3adbd]">{lead}</p>}
    </div>
  );
}

/** Real screenshot, floating on black with a soft blue under-glow. */
function Shot({ src, alt, w = 2880, h = 1800, sizes, priority = false }: { src: string; alt: string; w?: number; h?: number; sizes: string; priority?: boolean }) {
  return (
    <div className="lp-shot">
      <Image src={src} alt={alt} width={w} height={h} sizes={sizes} priority={priority} loading={priority ? undefined : "lazy"} unoptimized className="block h-auto w-full rounded-[10px]" />
    </div>
  );
}

/** Android app view (an HTML rebuild of the app's screens, rendered to an image, already framed). */
function Phone({ src, alt, className = "", priority = false }: { src: string; alt: string; className?: string; priority?: boolean }) {
  return <Image src={src} alt={alt} width={784} height={1640} sizes="(min-width: 1024px) 260px, 40vw" priority={priority} loading={priority ? undefined : "lazy"} unoptimized className={`lp-phone h-auto ${className}`} />;
}

function Points({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 space-y-2.5">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-3 text-[15px] leading-relaxed text-[#dbe2ec]">
          <span aria-hidden className="lp-mark lp-mark-yes mt-0.5">
            <Check className="size-3.5" strokeWidth={2.5} />
          </span>
          {t}
        </li>
      ))}
    </ul>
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
    { href: "#alur", label: c.nav.how },
    { href: "#faq", label: c.nav.faq },
  ];
  const faqTop = c.faq.top.map((i) => c.faq.items[i]!);
  const faqRest = c.faq.items.filter((_, i) => !c.faq.top.includes(i));
  const faqItem = (f: { q: string; a: string }) => (
    <details key={f.q} className="group">
      <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3.5 text-[16px] font-semibold text-white hover:text-[#9cc0ff] [&::-webkit-details-marker]:hidden">
        {f.q}
        <ChevronDown aria-hidden className="size-5 shrink-0 text-[#a3adbd] transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <p className="max-w-2xl pb-5 text-[15px] leading-relaxed text-[#a3adbd]">{f.a}</p>
    </details>
  );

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
      <main id="konten">
        {/* Hero: headline with the dot-matrix phrase, one value line, two actions, then the real
            web dashboard with the Android app layered on it. */}
        <BoardLive className="lp-hero relative isolate overflow-hidden">
          <div aria-hidden className="lp-aurora" />
          <section aria-labelledby="hero-title" className="mx-auto max-w-6xl px-4 pt-28 pb-12 md:px-6 md:pt-36 md:pb-16">
            <div className="mx-auto max-w-4xl text-center">
              <h1 id="hero-title" className="text-[38px] leading-[1.04] font-bold tracking-[-0.025em] text-white sm:text-[54px] lg:text-[64px]">
                <span className="block">{c.hero.line1}</span>
                <PixelWord text={c.hero.pixel} className="mx-auto mt-2 block w-full max-w-[760px] sm:mt-3" />
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-[18px] leading-relaxed text-[#c3ccd9]">{c.hero.lead}</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/daftar" className="lp-btn lp-btn-glow min-h-12 px-7 text-[16px]">
                  <UserPlus aria-hidden className="size-4" />
                  {c.hero.primary}
                </Link>
                <Link href="/login" className="lp-btn min-h-12 px-7 text-[16px]">
                  <LogIn aria-hidden className="size-4" />
                  {c.hero.secondary}
                </Link>
              </div>
              <p className="lp-eyebrow mx-auto mt-6 max-w-xl justify-center text-center leading-relaxed normal-case tracking-[0.02em]">{c.hero.channels}</p>
            </div>

            <figure className="mx-auto mt-12 max-w-[1000px] sm:mt-14">
              <div className="relative pr-[14%] lg:pr-[12%]">
                <Shot priority src="/landing/dashboard.webp" alt={c.hero.webAlt} sizes="(min-width: 1152px) 900px, 86vw" />
                <div className="absolute right-0 -bottom-8 w-[27%] max-w-[250px] sm:-bottom-10 lg:w-[24%]">
                  <Phone priority src="/landing/android-dashboard.webp" alt={c.hero.phoneAlt} className="w-full" />
                </div>
              </div>
              <figcaption className="mt-14 text-center text-[13px] text-[#a3adbd] sm:mt-16">{c.hero.caption}</figcaption>
            </figure>
          </section>
        </BoardLive>

        {/* Problem to solution: three pains and what replaces them. */}
        <section aria-labelledby="kenapa" className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
          <Heading id="kenapa" eyebrow={c.problems.eyebrow} title={c.problems.title} />
          <ul className="mt-10 grid gap-4 lg:grid-cols-3">
            {c.problems.items.map((p) => (
              <li key={p.fix} className="lp-tile flex flex-col overflow-hidden">
                <div className="flex gap-3 border-b border-white/10 p-5">
                  <span aria-hidden className="lp-mark lp-mark-no">
                    <X className="size-3.5" strokeWidth={2.5} />
                  </span>
                  <p className="text-[15px] leading-relaxed text-[#a3adbd]">
                    <span className="sr-only">{c.problems.before}: </span>
                    {p.pain}
                  </p>
                </div>
                <div className="flex flex-1 gap-3 p-5">
                  <span aria-hidden className="lp-mark lp-mark-yes">
                    <Check className="size-3.5" strokeWidth={2.5} />
                  </span>
                  <p className="text-[15px] leading-relaxed font-semibold text-white">
                    <span className="sr-only">{c.problems.after}: </span>
                    {p.fix}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* The daily flow in four real screenshots. */}
        <section aria-labelledby="alur" className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
          <Heading id="alur" eyebrow={c.flow.eyebrow} title={c.flow.title} lead={c.flow.lead} />
          <ol tabIndex={0} aria-labelledby="alur" className="lp-flow mt-10 focus-visible:outline-2 focus-visible:outline-[#7fb0ff] -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-5 sm:gap-y-8 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
            {c.flow.steps.map((s, i) => (
              <li key={s.title} className="lp-rv w-[82%] shrink-0 snap-start sm:w-auto">
                <Shot src={FLOW_SHOTS[i]!.src} w={FLOW_SHOTS[i]!.w} h={FLOW_SHOTS[i]!.h} alt={s.alt} sizes="(min-width: 1024px) 270px, (min-width: 640px) 46vw, 92vw" />
                <div className="mt-4 flex gap-3">
                  <span aria-hidden className="lp-step">{i + 1}</span>
                  <div>
                    <h3 className="text-[17px] leading-snug font-semibold text-white">
                      <span className="sr-only">
                        {c.flow.stepLabel} {i + 1}:{" "}
                      </span>
                      {s.title}
                    </h3>
                    <p className="mt-1 text-[14.5px] leading-relaxed text-[#a3adbd]">{s.body}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-[13px] text-[#a3adbd]">{c.flow.caption}</p>
        </section>

        {/* Features: every module, grouped in tabs. */}
        <section aria-labelledby="fitur" className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
          <Heading id="fitur" eyebrow={c.features.eyebrow} title={c.features.title} lead={c.features.lead} />
          <FeatureTabs label={c.features.tabsLabel} labels={c.features.groups.map((g) => g.label)}>
            {c.features.groups.map((g) => (
              <div key={g.label}>
                <p className="text-[15px] text-[#a3adbd]">{g.lead}</p>
                <ul className="mt-5 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
                  {g.items.map((idx) => {
                    const f = c.features.items[idx]!;
                    const Icon = FEATURE_ICONS[idx]!;
                    return (
                      <li key={f.title} className="lp-feature flex gap-4 bg-black p-5">
                        <span aria-hidden className="lp-icon">
                          <Icon className="size-[18px]" />
                        </span>
                        <div>
                          <h3 className="text-[16px] font-semibold text-white">{f.title}</h3>
                          <p className="mt-1 text-[14.5px] leading-relaxed text-[#a3adbd]">{f.body}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </FeatureTabs>
        </section>

        {/* AI Agent and the Android app, side by side as two tiles. */}
        <div className="relative isolate">
          <div aria-hidden className="lp-aurora lp-aurora-low" />
          <div className="mx-auto grid max-w-6xl gap-5 px-4 py-12 md:px-6 md:py-16 lg:grid-cols-12">
            <section aria-labelledby="ai" className="lp-tile flex flex-col p-6 sm:p-8 lg:col-span-7">
              <p className="lp-eyebrow">{c.ai.eyebrow}</p>
              <h2 id="ai" className="mt-3 scroll-mt-24 text-[28px] leading-[1.1] font-bold tracking-[-0.02em] text-white sm:text-[34px]">
                <T t={c.ai.title} />
              </h2>
              <p className="mt-3 text-[16px] leading-relaxed text-[#a3adbd]">{c.ai.lead}</p>
              <Points items={c.ai.points} />
              <figure className="mt-auto pt-7">
                <Shot src="/landing/ai.webp" alt={c.ai.alt} sizes="(min-width: 1024px) 600px, 88vw" />
                <figcaption className="mt-3 text-[13px] text-[#a3adbd]">{c.ai.caption}</figcaption>
              </figure>
            </section>
            <section aria-labelledby="hp" className="lp-tile flex flex-col p-6 sm:p-8 lg:col-span-5">
              <p className="lp-eyebrow">{c.mobile.eyebrow}</p>
              <h2 id="hp" className="mt-3 scroll-mt-24 text-[28px] leading-[1.1] font-bold tracking-[-0.02em] text-white sm:text-[34px]">
                <T t={c.mobile.title} />
              </h2>
              <p className="mt-3 text-[16px] leading-relaxed text-[#a3adbd]">{c.mobile.lead}</p>
              <Points items={c.mobile.points} />
              <figure className="mt-auto pt-7">
                <div className="flex items-start justify-center gap-4">
                  <Phone src="/landing/android-dashboard.webp" alt={c.mobile.alts[0]} className="w-[46%] max-w-[190px]" />
                  <Phone src="/landing/android-pesanan.webp" alt={c.mobile.alts[1]} className="mt-6 w-[46%] max-w-[190px]" />
                </div>
                <figcaption className="mt-4 text-center text-[13px] text-[#a3adbd]">{c.mobile.caption}</figcaption>
              </figure>
            </section>
          </div>
        </div>

        {/* FAQ: the six most asked; the rest behind one disclosure. */}
        <section aria-labelledby="faq" className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-16">
            <div className="lg:sticky lg:top-12 lg:self-start">
              <Heading id="faq" eyebrow={c.faq.eyebrow} title={c.faq.title} />
            </div>
            <div>
              <div className="divide-y divide-white/10 border-y border-white/10">{faqTop.map(faqItem)}</div>
              {faqRest.length > 0 && (
                <details className="lp-faq-more group/more mt-2">
                  <summary className="flex min-h-12 list-none items-center gap-2 text-[15px] font-semibold text-[#9cc0ff] hover:text-white [&::-webkit-details-marker]:hidden">
                    {c.faq.more} ({faqRest.length})
                    <ChevronDown aria-hidden className="size-4 transition-transform duration-200 group-open/more:rotate-180" />
                  </summary>
                  <div className="divide-y divide-white/10 border-b border-white/10">{faqRest.map(faqItem)}</div>
                </details>
              )}
            </div>
          </div>
        </section>

        {/* Final CTA card. */}
        <section aria-labelledby="cta-title" className="relative isolate px-4 py-12 md:px-6 md:py-16">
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
                <ArrowRight aria-hidden className="size-4" />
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
