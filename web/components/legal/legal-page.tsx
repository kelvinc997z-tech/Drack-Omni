import Link from "next/link";
import type { ReactNode } from "react";
import { LandingBrand } from "@/components/landing/brand";

/** Contact address for privacy and terms questions; to be confirmed by the owner (docs/deploy-cloudflare.md). */
export const LEGAL_EMAIL = "privasi@drack.online";
export const COMPANY = "PT Drack Things Indonesia";

/** Shell of the public legal pages: landing header, one readable column in a soft tile, landing-style footer. */
export function LegalPage({ title, updated, intro, children }: { title: string; updated: string; intro: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="soft-bar sticky top-0 z-40 border-b border-soft-line shadow-[0_10px_20px_-14px_var(--neu-dark)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <LandingBrand />
          <Link href="/login" className="btn">Masuk</Link>
        </div>
      </header>
      <main id="konten" className="mx-auto max-w-3xl px-4 py-10 md:px-6 md:py-14">
        <article className="tile p-6 md:p-10">
          <h1 className="font-serif text-[30px] leading-[1.1] font-bold tracking-[-0.015em] md:text-[36px]">{title}</h1>
          <p className="mt-2 text-sm text-muted">Terakhir diperbarui {updated}</p>
          <div className="mt-6 space-y-3 text-[15px] leading-relaxed">{intro}</div>
          <div className="mt-8 space-y-8 border-t border-rule pt-6 text-[15px] leading-relaxed">{children}</div>
        </article>
      </main>
      <footer className="soft-bar border-t border-soft-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 md:flex-row md:items-center md:justify-between md:px-6">
          <p className="text-xs text-muted">© {new Date().getFullYear()} {COMPANY}. Drack Omni (drack.online).</p>
          <nav aria-label="Tautan legal">
            <ul className="flex flex-wrap items-center gap-1 max-md:-ml-3.5">
              <li><Link href="/kebijakan-privasi" className="btn-ghost">Kebijakan Privasi</Link></li>
              <li><Link href="/syarat-layanan" className="btn-ghost">Syarat Layanan</Link></li>
              <li><Link href="/" className="btn-ghost">Beranda</Link></li>
            </ul>
          </nav>
        </div>
      </footer>
    </>
  );
}

/** One numbered section of a legal page. */
export function LegalSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-serif text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-muted">
      {items.map((it, i) => <li key={i}>{it}</li>)}
    </ul>
  );
}
