import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export { ChannelBadge, Empty, StatusBadge } from "./ui-client";

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  leading,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  leading?: ReactNode;
}) {
  return (
    <header className="mb-5 md:mb-6">
      {back && (
        <Link href={back.href} className="no-print mb-2 -ml-1 inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-sm text-muted hover:text-fg md:min-h-0">
          <ChevronLeft aria-hidden className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <div className="min-w-0">
            <h1 className="text-[22px] leading-tight font-semibold tracking-tight md:text-2xl">{title}</h1>
            {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

type Tone = "default" | "warn" | "good" | "danger";
const TONE_TEXT: Record<Tone, string> = { default: "text-fg", warn: "text-warning", good: "text-success", danger: "text-danger" };

export function Stat({ label, value, hint, tone = "default" }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="card px-4 py-3.5">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={`mt-1 text-xl font-semibold tracking-tight tabular-nums md:text-[22px] ${TONE_TEXT[tone]}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className = "",
  id,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`card ${className}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Text link used in card headers ("Lihat laporan"). */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center rounded-sm text-xs font-medium text-primary hover:underline md:min-h-0">
      {children}
    </Link>
  );
}

/**
 * Neutral product tile: initials of the product name. Replaces emoji thumbnails so
 * the catalogue reads as a business record, not a chat message.
 */
export function ProductThumb({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials =
    name
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?";
  const cls = size === "lg" ? "size-12 text-base" : size === "sm" ? "size-7 text-[11px]" : "size-9 text-xs";
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-md border border-border bg-surface-2 font-semibold text-neutral-strong ${cls}`}>
      {initials}
    </span>
  );
}

/** Product name + SKU cell used across tables. */
export function ProductCell({ name, sku, href, thumb = true }: { name: string; sku: string; href?: string; thumb?: boolean }) {
  const body = (
    <span className="flex min-w-0 items-center gap-2.5">
      {thumb && <span className="max-sm:hidden"><ProductThumb name={name} /></span>}
      <span className="min-w-0">
        <span className="block font-medium text-fg">{name}</span>
        <span className="code block whitespace-nowrap text-muted">{sku}</span>
      </span>
    </span>
  );
  return href ? (
    <Link href={href} className="group block rounded-sm hover:[&_span.font-medium]:text-primary hover:[&_span.font-medium]:underline">
      {body}
    </Link>
  ) : (
    body
  );
}
