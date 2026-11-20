import Link from "next/link";
import { LogoMark } from "@/components/logo";

/** Logo mark + wordmark, the same as the app top bar, linking back to the landing page. */
export function LandingBrand({ subtitle = true, compact = false }: { subtitle?: boolean; compact?: boolean }) {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-sm leading-tight">
      <LogoMark size={36} className="shrink-0" />
      <span className="flex flex-col justify-center">
        <span className={`font-serif text-lg font-semibold tracking-tight ${compact ? "max-[400px]:sr-only" : ""}`}>Drack Omni</span>
        {subtitle && <span className="block text-[12px] text-muted max-sm:hidden">ERP Shopee · TikTok Shop · Tokopedia</span>}
      </span>
    </Link>
  );
}
