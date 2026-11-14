import Link from "next/link";

/** Same "D" mark and wordmark as the app sidebar, linking back to the landing page. */
export function LandingBrand({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-md">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-sm font-bold text-on-primary">
        D
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-tight">Drack Omni</span>
        {subtitle && <span className="block text-[11px] text-muted max-sm:hidden">Shopee · TikTok Shop · Tokopedia</span>}
      </span>
    </Link>
  );
}
