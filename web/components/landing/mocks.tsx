import { Printer, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { ChannelBadge, StatusBadge } from "@/components/ui-client";
import type { Channel, OrderStatus } from "@/lib/types";

/*
 * Static pictures of real Drack Omni screens, built from the same tokens and badges
 * the app uses. Every mock is aria-hidden inside a <figure> whose caption says what it
 * shows, and the sample rows reuse products and ID formats from the demo seed data.
 * Nothing in here is interactive: "buttons" are spans so there are no dead controls.
 */

function FakeButton({ children, primary = false }: { children: ReactNode; primary?: boolean }) {
  return (
    <span
      className={`inline-flex h-8 items-center gap-1.5 rounded-sm border px-3 text-xs font-medium whitespace-nowrap ${
        primary ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-fg"
      }`}
    >
      {children}
    </span>
  );
}

export function MockCaption({ children }: { children: ReactNode }) {
  return <figcaption className="mt-3 text-xs text-muted">{children}</figcaption>;
}

/* ------------------------------------------------------------------ */

export function OversellMock() {
  const rows: { channel: Channel; shown: string; note: string; bad: boolean }[] = [
    { channel: "tiktok", shown: "0", note: "Terjual pukul 10.02", bad: false },
    { channel: "shopee", shown: "1", note: "Masih bisa dibeli", bad: true },
    { channel: "tokopedia", shown: "1", note: "Masih bisa dibeli", bad: true },
  ];
  return (
    <div aria-hidden className="card overflow-hidden select-none">
      <div className="border-b border-border px-4 py-3">
        <div className="text-sm font-semibold">Kaos Basic Cotton Hitam - L</div>
        <div className="code text-muted">KAO-BSC-HTM-L</div>
      </div>
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-2 px-4 py-2.5 text-sm">
        <span className="text-muted">Stok di gudang</span>
        <span className="font-semibold tabular-nums">0</span>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.channel} className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0">
            <span className="min-w-0">
              <ChannelBadge channel={r.channel} />
              <span className={`mt-0.5 flex items-center gap-1 text-xs ${r.bad ? "font-medium text-danger" : "text-muted"}`}>
                {r.bad && <TriangleAlert className="size-3.5 shrink-0" />}
                {r.note}
              </span>
            </span>
            <span className="text-right">
              <span className="block text-[11px] text-muted">Stok tampil</span>
              <span className={`text-base font-semibold tabular-nums ${r.bad ? "text-danger" : "text-fg"}`}>{r.shown}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Flagship feature: how the pushed quantity is calculated             */
/* ------------------------------------------------------------------ */

function Term({ label, value, hint, accent = false }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <div className={`min-w-0 rounded-md border px-2.5 py-2 sm:px-3 sm:py-2.5 ${accent ? "border-primary bg-primary-soft" : "border-border bg-surface"}`}>
      <div className={`text-xs ${accent ? "font-medium text-primary" : "text-muted"}`}>{label}</div>
      <div className={`text-lg font-semibold tabular-nums sm:text-xl ${accent ? "text-primary" : "text-fg"}`}>{value}</div>
      {hint && <div className="text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

function Op({ children }: { children: ReactNode }) {
  return <span className="grid place-items-center text-lg font-medium text-muted">{children}</span>;
}

const EQ = "grid grid-cols-[minmax(0,1fr)_0.75rem_minmax(0,1fr)_0.75rem_minmax(0,1fr)] gap-1.5 sm:grid-cols-[minmax(0,1fr)_1.25rem_minmax(0,1fr)_1.25rem_minmax(0,1fr)] sm:gap-2";

export function StockSyncMock() {
  const listings: { channel: Channel; title: string }[] = [
    { channel: "shopee", title: "Kaos Polos Cotton Combed 30s Hitam L" },
    { channel: "tiktok", title: "Kaos Basic Hitam Size L Cotton" },
    { channel: "tokopedia", title: "Kaos Polos Hitam L Premium Cotton" },
  ];
  return (
    <div aria-hidden className="card p-4 select-none sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="text-sm font-semibold">Kaos Basic Cotton Hitam - L</div>
        <div className="code text-muted">KAO-BSC-HTM-L</div>
      </div>

      <div className="mt-4 space-y-2">
        <div className={EQ}>
          <Term label="Stok fisik" value="40" hint="2 gudang" />
          <Op>−</Op>
          <Term label="Dipesan" value="6" hint="belum dikirim" />
          <Op>=</Op>
          <Term label="Tersedia" value="34" />
        </div>
        <div className={EQ}>
          <Term label="Tersedia" value="34" />
          <Op>×</Op>
          <Term label="Buffer" value="90%" hint="sisa 10%" />
          <Op>=</Op>
          <Term label="Dikirim" value="30" hint="ke tiap listing" accent />
        </div>
      </div>

      <ul className="mt-4 divide-y divide-border rounded-md border border-border">
        {listings.map((l) => (
          <li key={l.channel} className="flex items-center justify-between gap-3 px-3 py-2.5">
            <span className="min-w-0">
              <ChannelBadge channel={l.channel} />
              <span className="mt-0.5 block truncate text-xs text-muted">{l.title}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-sm font-semibold tabular-nums">30</span>
              <span className="text-[11px] font-medium text-success">Tersinkron</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Order status flow (identity motif: the same tones as the app)       */
/* ------------------------------------------------------------------ */

export function StatusFlowMock() {
  const flow: OrderStatus[] = ["unpaid", "to_process", "ready_to_ship", "shipped", "completed"];
  return (
    <ol aria-label="Urutan status pesanan" className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
      {flow.map((s, i) => (
        <li key={s} className="flex items-center gap-1.5">
          <StatusBadge status={s} />
          {i < flow.length - 1 && (
            <span aria-hidden className="text-xs text-muted">
              ›
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* SKU mapping                                                         */
/* ------------------------------------------------------------------ */

export function MappingMock() {
  const rows: { channel: Channel; title: string; mapped: boolean }[] = [
    { channel: "shopee", title: "Hoodie Zipper Pria Abu XL", mapped: true },
    { channel: "tiktok", title: "Hoodie Zip Abu-abu Size XL", mapped: true },
    { channel: "tokopedia", title: "Jaket Hoodie Zipper Abu XL", mapped: false },
  ];
  return (
    <div aria-hidden className="card overflow-hidden select-none">
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-surface-2 text-[11px] font-semibold text-neutral-strong">HZ</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">Hoodie Zipper Abu - XL</span>
          <span className="code block text-muted">HDY-ZIP-ABU-XL</span>
        </span>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.channel} className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5 last:border-b-0">
            <span className="min-w-0">
              <ChannelBadge channel={r.channel} />
              <span className="mt-0.5 block truncate text-xs text-muted">{r.title}</span>
            </span>
            {r.mapped ? (
              <span className="tag shrink-0 bg-success-soft text-success">Terpetakan</span>
            ) : (
              <span className="tag shrink-0 bg-danger-soft text-danger">Belum di-mapping</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Picking list                                                        */
/* ------------------------------------------------------------------ */

export function PickingMock() {
  const rows = [
    { wh: "Gudang Cabang", sku: "HIJ-VOAL-MOCCA", name: "Hijab Voal Mocca", qty: 3 },
    { wh: "Gudang Utama", sku: "KMJ-OXF-PTH-M", name: "Kemeja Oxford Putih - M", qty: 2 },
    { wh: "Gudang Utama", sku: "SPT-SNK-PTH-42", name: "Sepatu Sneakers Putih - 42", qty: 1 },
  ];
  return (
    <div aria-hidden className="card overflow-hidden select-none">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <span className="text-sm font-semibold">Picking List</span>
        <FakeButton>
          <Printer className="size-3.5" />
          Cetak
        </FakeButton>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_2.5rem_1.25rem] gap-x-3 border-b border-border bg-surface-2 px-4 py-2 text-xs font-semibold text-muted">
        <span>Produk</span>
        <span className="text-right">Qty</span>
        <span />
      </div>
      <ul className="text-[13px]">
        {rows.map((r) => (
          <li key={r.sku} className="grid grid-cols-[minmax(0,1fr)_2.5rem_1.25rem] items-center gap-x-3 border-b border-border px-4 py-2.5 last:border-b-0">
            <span className="min-w-0">
              <span className="block truncate">{r.name}</span>
              <span className="code block truncate text-muted">
                {r.sku} <span className="font-sans">· {r.wh}</span>
              </span>
            </span>
            <span className="text-right font-semibold tabular-nums">{r.qty}</span>
            <span className="size-4 rounded-[3px] border border-border-strong" />
          </li>
        ))}
      </ul>
    </div>
  );
}
