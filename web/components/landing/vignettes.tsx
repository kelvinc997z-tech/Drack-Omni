import type { ReactNode } from "react";
import { ChannelBadge, StatusBadge } from "@/components/ui-client";
import type { Channel, OrderStatus } from "@/lib/types";

/*
 * Small pictures of real Drack Omni screens for the landing bento tiles, built from the
 * same tokens, badges and demo-seed products as the app. All aria-hidden: the tile text says
 * what they show. Nothing here is interactive.
 */

function Well({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div aria-hidden className={`soft-inset rounded-lg p-3 select-none ${className}`}>
      {children}
    </div>
  );
}

/** Three rows of the orders queue: one per channel, status tags as in the app. */
export function OrdersVignette() {
  const rows: { ch: Channel; no: string; item: string; status: OrderStatus }[] = [
    { ch: "shopee", no: "261100111840", item: "Kaos Basic Cotton Hitam - L × 1", status: "to_process" },
    { ch: "tiktok", no: "577900111581", item: "Hijab Voal Mocca × 1", status: "to_process" },
    { ch: "tokopedia", no: "INV/2611/00111396", item: "Sepatu Sneakers Putih - 42 × 1", status: "ready_to_ship" },
  ];
  return (
    <Well className="space-y-2">
      {rows.map((r) => (
        <div key={r.no} className="flex items-center gap-3 rounded-md bg-surface px-3 py-2 shadow-[var(--shadow-raise-sm)]">
          <span className="size-4 shrink-0 rounded-[4px] border border-border-strong" />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2">
              <ChannelBadge channel={r.ch} />
              <span className="code truncate text-fg">{r.no}</span>
            </span>
            <span className="block truncate text-xs text-muted">{r.item}</span>
          </span>
          <StatusBadge status={r.status} />
        </div>
      ))}
    </Well>
  );
}

/** One SKU: physical minus reserved is available; buffer 90% gives the number pushed to every listing. */
export function StockVignette() {
  const cell = (label: string, value: string, accent = false) => (
    <div className={`rounded-md px-2.5 py-2 ${accent ? "bg-primary text-on-primary" : "bg-surface shadow-[var(--shadow-raise-sm)]"}`}>
      <div className={`text-[12px] ${accent ? "text-on-primary/85" : "text-muted"}`}>{label}</div>
      <div className="text-xl leading-tight font-bold tabular-nums">{value}</div>
    </div>
  );
  return (
    <Well>
      <div className="mb-2 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-fg">Kemeja Oxford Putih - M</span>
        <span className="code text-muted">KMJ-OXF-PTH-M</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {cell("Fisik", "79")}
        {cell("Dipesan", "4")}
        {cell("Tersedia", "75")}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 rounded-md bg-surface px-2.5 py-2 text-xs shadow-[var(--shadow-raise-sm)]">
        <span className="text-muted">Buffer 90%, dikirim ke 3 listing</span>
        <span className="text-base font-bold text-primary tabular-nums">67</span>
      </div>
    </Well>
  );
}

/** Hero overlay: what each channel shows after a sale on TikTok Shop. */
export function SyncCard() {
  const rows: { ch: Channel; shown: number }[] = [
    { ch: "shopee", shown: 67 },
    { ch: "tiktok", shown: 67 },
    { ch: "tokopedia", shown: 67 },
  ];
  return (
    <div aria-hidden className="card w-full max-w-[19rem] p-4 select-none">
      <p className="eyebrow">Stok dikirim ke listing</p>
      <p className="mt-1 text-sm font-semibold text-fg">Kemeja Oxford Putih - M</p>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li key={r.ch} className="soft-inset flex items-center justify-between rounded-md px-3 py-2">
            <ChannelBadge channel={r.ch} />
            <span className="text-base font-bold tabular-nums">{r.shown}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Terkirim otomatis setelah pesanan dibayar</p>
    </div>
  );
}

/** Monthly net profit as a tiny bar chart, the shape of the Laba rugi chart. */
export function ProfitVignette() {
  const bars = [38, 52, 46, 61, 58, 74];
  const months = ["Jun", "Jul", "Agu", "Sep", "Okt", "Nov"];
  return (
    <div aria-hidden className="rounded-lg bg-white/10 p-3 select-none">
      <div className="flex h-24 items-end gap-2">
        {bars.map((h, i) => (
          <div key={i} className={`flex-1 rounded-t-[4px] ${i === bars.length - 1 ? "bg-white" : "bg-[#c6d8ff]"}`} style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mt-1 flex gap-2 text-[11px] text-[#dbe6ff]">
        {months.map((m) => (
          <span key={m} className="flex-1 text-center">
            {m}
          </span>
        ))}
      </div>
    </div>
  );
}

/** One master SKU mapped to listings on three channels. */
export function MappingVignette() {
  const rows: { ch: Channel; title: string; ok: boolean }[] = [
    { ch: "shopee", title: "Hoodie Zipper Pria Abu XL", ok: true },
    { ch: "tiktok", title: "Hoodie Zip Abu-abu Size XL", ok: true },
    { ch: "tokopedia", title: "Jaket Hoodie Zipper Abu XL", ok: false },
  ];
  return (
    <Well className="space-y-1.5">
      <div className="code mb-1 text-xs text-muted">HDY-ZIP-ABU-XL</div>
      {rows.map((r) => (
        <div key={r.ch} className="flex items-center justify-between gap-2 rounded-md bg-surface px-2.5 py-1.5 text-xs shadow-[var(--shadow-raise-sm)]">
          <span className="min-w-0">
            <ChannelBadge channel={r.ch} />
            <span className="block truncate text-muted">{r.title}</span>
          </span>
          <span className={`tag shrink-0 ${r.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>{r.ok ? "Terpetakan" : "Belum"}</span>
        </div>
      ))}
    </Well>
  );
}

/** Channel marks used in the hero: a dot and the name, no logos. */
export function ChannelMarks() {
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <ChannelBadge channel="shopee" />
      <ChannelBadge channel="tiktok" />
      <ChannelBadge channel="tokopedia" />
    </span>
  );
}
