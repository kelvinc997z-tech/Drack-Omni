import Link from "next/link";

/** Serif wordmark, the same as the app sidebar (no logo mark has been supplied), linking back to the landing page. */
export function LandingBrand({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <Link href="/" className="flex min-h-11 flex-col justify-center rounded-sm leading-tight">
      <span className="font-serif text-lg font-semibold tracking-tight">Drack Omni</span>
      {subtitle && <span className="block text-[12px] text-muted max-sm:hidden">ERP Shopee · TikTok Shop · Tokopedia</span>}
    </Link>
  );
}
