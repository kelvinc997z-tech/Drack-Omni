import { ArrowRight, Bot, ChevronDown, Lightbulb, Link2, PenLine, ShieldCheck, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export type AiToolId = "agent" | "mapping" | "forecast" | "insight" | "seo";

/** The five AI tools: what each does, when to reach for it, and its one action. Same order as the AI tabs. */
export const AI_TOOLS: { id: AiToolId; href: string; title: string; icon: ReactNode; what: string; when: string; cta: string }[] = [
  { id: "agent", href: "/ai", title: "Agent pesanan", icon: <Bot />, what: "Mengusulkan langkah berikutnya untuk tiap pesanan di antrean.", when: "Saat banyak pesanan menunggu diproses.", cta: "Analisis antrean" },
  { id: "mapping", href: "/ai/mapping", title: "Mapping SKU", icon: <Link2 />, what: "Mencarikan master SKU untuk listing yang belum di-mapping.", when: "Setelah impor listing baru dari marketplace.", cta: "Cari pasangan SKU" },
  { id: "forecast", href: "/ai/forecast", title: "Ramalan stok", icon: <TrendingUp />, what: "Menunjukkan SKU yang segera habis dan jumlah yang perlu dipesan.", when: "Sebelum belanja ke pemasok.", cta: "Lihat ramalan" },
  { id: "insight", href: "/ai/insight", title: "Insight", icon: <Lightbulb />, what: "Merangkum penjualan: tren, toko dan SKU terbaik, hal yang janggal.", when: "Untuk evaluasi mingguan atau bulanan.", cta: "Buat insight" },
  { id: "seo", href: "/ai/seo", title: "SEO listing", icon: <PenLine />, what: "Menulis judul dan deskripsi produk sesuai batas tiap marketplace.", when: "Saat membuat atau merapikan listing.", cta: "Tulis judul" },
];

/** Leading chip for an AI page header, so the current tool is obvious next to its title. */
export function AiToolChip({ id }: { id: AiToolId }) {
  const tool = AI_TOOLS.find((t) => t.id === id)!;
  return (
    <span aria-hidden className="chip size-11 [&>svg]:size-5">
      {tool.icon}
    </span>
  );
}

/** The approval rule, said once per AI page, plainly. */
export function AiApprovalNote({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-sm text-neutral-strong ${className}`}>
      <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
      <span>
        <b className="font-semibold text-fg">AI hanya mengusulkan.</b> Tidak ada yang berubah sampai Anda menyetujuinya.
      </span>
    </p>
  );
}

/**
 * "Apa yang bisa dibantu AI": intro tile on the AI hub with one card per tool. Open on a first visit,
 * folded to one line once there is a plan to review, so it never pushes the work down.
 */
export function AiToolsIntro({ current, open }: { current: AiToolId; open: boolean }) {
  return (
    <details open={open} className="group tile mb-5 p-0! md:mb-6">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-4 md:px-6 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="h-section block">Apa yang bisa dibantu AI</span>
          <span className="mt-0.5 block text-sm text-muted">Lima alat. AI hanya mengusulkan; tidak ada yang berubah sampai Anda menyetujui.</span>
        </span>
        <span className="text-sm font-semibold text-primary group-open:hidden max-sm:sr-only">Tampilkan</span>
        <span className="hidden text-sm font-semibold text-primary group-open:inline max-sm:sr-only">Sembunyikan</span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-primary transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <ul className="grid gap-3 px-5 pb-5 sm:grid-cols-2 sm:gap-4 md:px-6 md:pb-6 xl:grid-cols-5">
        {AI_TOOLS.map((t) => {
          const here = t.id === current;
          return (
            <li key={t.id} aria-current={here ? "page" : undefined} className={`rounded-lg border ${here ? "soft-inset border-primary/60" : "border-border"}`}>
              {/* Phones: one tappable row per tool, so the five fit in about one screen */}
              <Link href={here ? "#langkah" : t.href} className="flex min-h-11 items-start gap-3 rounded-lg p-3 sm:hidden">
                <span aria-hidden className="chip size-9 [&>svg]:size-4">{t.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">
                    {t.title}
                    {here && <span className="ml-2 text-xs text-primary">Anda di sini</span>}
                  </span>
                  <span className="mt-0.5 block text-sm text-neutral-strong">{t.what}</span>
                </span>
                <ArrowRight aria-hidden className="mt-2 size-4 shrink-0 text-primary" />
              </Link>
              <div className="flex h-full flex-col p-4 max-sm:hidden">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden className="chip size-9 [&>svg]:size-4">{t.icon}</span>
                  <h2 className="min-w-0 text-[15px] font-semibold">
                    {t.title}
                    {here && <span className="block text-xs font-semibold text-primary">Anda di sini</span>}
                  </h2>
                </div>
                <p className="mt-2 text-sm">{t.what}</p>
                <p className="mt-1 text-xs text-muted">
                  <span className="font-semibold">Kapan:</span> {t.when}
                </p>
                <div className="mt-auto pt-3">
                  {here ? (
                    <a href="#langkah" className="btn btn-sm w-full">
                      Mulai di bawah
                    </a>
                  ) : (
                    <Link href={t.href} className="btn btn-sm w-full">
                      {t.cta}
                      <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
