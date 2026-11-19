import { ChevronLeft, ChevronRight } from "lucide-react";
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
    <header className="mb-6 md:mb-7">
      {back && (
        <Link href={back.href} className="no-print mb-2 -ml-1 inline-flex min-h-11 items-center gap-1 rounded-sm px-1 text-sm text-muted hover:text-fg hover:underline md:min-h-8">
          <ChevronLeft aria-hidden className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <div className="min-w-0">
            <h1 className="font-serif text-[24px] leading-[1.15] font-semibold tracking-[-0.01em] md:text-[28px]">{title}</h1>
            {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="no-print flex max-w-full min-w-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

type Tone = "default" | "warn" | "good" | "danger";
const TONE_TEXT: Record<Tone, string> = { default: "text-fg", warn: "text-warning", good: "text-success", danger: "text-danger" };

/**
 * One figure: label, value, note, and an optional icon in an inset chip. Inside <StatRow> each Stat
 * is a small raised tile; as a bento cell pass `className="tile ..."`.
 */
export function Stat({
  label,
  value,
  hint,
  tone = "default",
  icon,
  href,
  className = "",
  size = "md",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  /** When set, the figure links to the page behind it. */
  href?: string;
  /** Extra classes for the figure's box, e.g. `tile md:col-span-3` for a bento cell. */
  className?: string;
  /** `lg`: the headline figure of a large tile. */
  size?: "md" | "lg";
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className={`eyebrow pt-1 ${href ? "group-hover:text-primary group-hover:underline" : ""}`}>{label}</div>
        {icon && (
          <span aria-hidden className="chip [&>svg]:size-[18px]">
            {icon}
          </span>
        )}
      </div>
      <div className={`leading-tight font-semibold tabular-nums [overflow-wrap:anywhere] ${icon ? "mt-1" : "mt-2"} ${size === "lg" ? "text-[34px] tracking-[-0.015em] md:text-[44px]" : "text-2xl tracking-[-0.01em] md:text-[26px] 2xl:text-[28px]"} ${TONE_TEXT[tone]}`}>{value}</div>
      {hint && <div className="mt-1.5 text-xs text-muted">{hint}</div>}
    </>
  );
  // With href the whole figure is the link (a large touch target); the label underlines on hover.
  return href ? (
    <Link href={href} className={`group card-lift block min-w-0 ${className}`}>
      {body}
    </Link>
  ) : (
    <div className={`min-w-0 ${className}`}>{body}</div>
  );
}

/** Row of figures, each a small raised tile; 1 column on narrow phones, 2 up to lg, one row from lg. */
export function StatRow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`stat-row ${className}`}>{children}</div>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className = "",
  id,
  icon,
}: {
  /** Lucide icon shown in an inset chip beside the title */
  icon?: ReactNode;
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
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-5 py-4 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <span aria-hidden className="chip size-9 [&>svg]:size-4">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold">{title}</h2>
              {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
            </div>
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Report block as a bento tile: raised soft panel, icon chip, serif heading, optional note and actions.
 * Used where a screen reads as a report (dashboard, reports, finance). Tables inside use `table-flush`
 * so they start at the tile's text edge and keep the statement rule under the header.
 */
export function Section({
  title,
  description,
  actions,
  children,
  className = "",
  id,
  icon,
}: {
  /** Lucide icon shown in an inset chip beside the heading */
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section aria-labelledby={id} className={`tile ${className}`}>
      <div className="section-rule mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          {icon && (
            <span aria-hidden className="chip [&>svg]:size-[18px]">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 id={id} className="h-section">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Text link used in card headers ("Lihat laporan"). */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline md:min-h-8">
      {children}
      <ChevronRight aria-hidden className="size-4" />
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
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full soft-inset font-semibold text-neutral-strong ${cls}`}>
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
    <Link href={href} className="group flex min-h-11 items-center rounded-sm hover:[&_span.font-medium]:text-primary hover:[&_span.font-medium]:underline">
      {body}
    </Link>
  ) : (
    body
  );
}
