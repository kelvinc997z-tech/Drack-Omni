import { BarChart3, ClipboardList, Download, LayoutDashboard, Package, Plug, Printer, RefreshCw, ShoppingBag, Store, TriangleAlert, Truck, User, Warehouse } from "lucide-react";
import type { ReactNode } from "react";
import { ChannelBadge, StatusBadge } from "@/components/ui-client";
import { rupiah } from "@/lib/format";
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
      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap ${
        primary ? "border-primary bg-primary text-on-primary" : "border-border-strong/60 bg-surface text-fg"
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
/* Hero: the Pesanan screen                                            */
/* ------------------------------------------------------------------ */

type MockOrder = {
  channel: Channel;
  id: string;
  store: string;
  time: string;
  items: { name: string; qty: number; sku: string | null }[];
  buyer: string;
  total: number;
  shipping: number;
  status: OrderStatus;
  courier: string;
  resi: string | null;
  warehouse: string;
  selected?: boolean;
};

const ORDERS: MockOrder[] = [
  {
    channel: "shopee",
    id: "261100104588",
    store: "Rumah Fashion",
    time: "09.14",
    items: [{ name: "Kemeja Oxford Putih - M", qty: 2, sku: "KMJ-OXF-PTH-M" }],
    buyer: "Dewi Lestari · Bandung",
    total: 270000,
    shipping: 12000,
    status: "to_process",
    courier: "SPX Express",
    resi: null,
    warehouse: "Gudang Utama",
    selected: true,
  },
  {
    channel: "tiktok",
    id: "577900104662",
    store: "Rumah Fashion",
    time: "09.31",
    items: [{ name: "Hijab Voal Mocca", qty: 3, sku: "HIJ-VOAL-MOCCA" }],
    buyer: "Putri Rahma · Surabaya",
    total: 144000,
    shipping: 9000,
    status: "to_process",
    courier: "J&T Express",
    resi: null,
    warehouse: "Gudang Cabang",
    selected: true,
  },
  {
    channel: "tokopedia",
    id: "INV/2611/00104625",
    store: "Rumah Fashion Official",
    time: "10.02",
    items: [{ name: "Kaos Polos Hitam L (varian lama)", qty: 1, sku: null }],
    buyer: "Rizky Pratama · Medan",
    total: 74000,
    shipping: 15000,
    status: "to_process",
    courier: "AnterAja",
    resi: null,
    warehouse: "Gudang Utama",
  },
  {
    channel: "shopee",
    id: "261100104699",
    store: "Rumah Fashion",
    time: "08.47",
    items: [{ name: "Sepatu Sneakers Putih - 42", qty: 1, sku: "SPT-SNK-PTH-42" }],
    buyer: "Andi Saputra · Depok",
    total: 291000,
    shipping: 12000,
    status: "ready_to_ship",
    courier: "J&T Express",
    resi: "TRK9013611",
    warehouse: "Gudang Utama",
  },
];

const RAIL = [
  { label: "Dashboard", Icon: LayoutDashboard },
  { label: "Pesanan", Icon: ShoppingBag, active: true, count: 3 },
  { label: "Produk", Icon: Package },
  { label: "Listing", Icon: Store, count: 1 },
  { label: "Stok & gudang", Icon: Warehouse },
  { label: "Laporan", Icon: BarChart3 },
  { label: "Toko terhubung", Icon: Plug },
];

const TABS = ["Semua", "Belum Bayar", "Perlu Diproses", "Siap Kirim", "Dalam Pengiriman"];

export function OrdersMock() {
  return (
    <div aria-hidden className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm select-none">
      {/* Address strip: the real domain, so the picture reads as this product. */}
      <div className="flex items-center gap-3 border-b border-border bg-surface-2 px-3 py-2">
        <span className="code truncate rounded-sm bg-surface px-2 py-0.5 text-muted">seller.drack.site/orders</span>
      </div>

      <div className="flex">
        <div className="w-52 shrink-0 border-r border-border bg-surface px-2.5 py-3 max-lg:hidden">
          <div className="mb-4 flex items-center gap-2 px-1.5">
            <span className="grid size-6 place-items-center rounded-[5px] bg-primary text-[11px] font-bold text-on-primary">D</span>
            <span className="text-[13px] font-semibold">Drack Omni</span>
          </div>
          <ul className="space-y-0.5">
            {RAIL.map(({ label, Icon, active, count }) => (
              <li
                key={label}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] ${active ? "bg-primary-soft font-semibold text-primary" : "text-neutral-strong"}`}
              >
                <Icon className="size-4 shrink-0" />
                <span className="flex-1">{label}</span>
                {count !== undefined && (
                  <span
                    className={`rounded-sm px-1.5 text-[11px] font-semibold tabular-nums ${label === "Listing" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"}`}
                  >
                    {count}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 flex-1 bg-bg px-3 pt-4 pb-5 sm:px-5 sm:pb-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="text-lg font-semibold tracking-tight">Pesanan</div>
              <div className="text-xs text-muted">Semua pesanan Shopee, TikTok Shop & Tokopedia dalam satu tempat</div>
            </div>
            <FakeButton primary>
              <RefreshCw className="size-3.5" />
              Tarik pesanan terbaru
            </FakeButton>
          </div>

          <div className="mt-4 flex gap-1 overflow-hidden border-b border-border text-[13px]">
            {TABS.map((t) => (
              <span
                key={t}
                className={`-mb-px border-b-2 px-2.5 py-2 whitespace-nowrap ${
                  t === "Perlu Diproses" ? "border-primary font-semibold text-fg" : "border-transparent text-muted"
                } ${t === "Semua" || t === "Dalam Pengiriman" ? "max-sm:hidden" : ""}`}
              >
                {t}
              </span>
            ))}
          </div>

          <div className="mt-3 overflow-hidden rounded-lg border border-border bg-surface text-[13px]">
            <div className="grid grid-cols-[2rem_1.3fr_1.6fr_0.9fr_0.9fr_1fr] border-b border-border bg-surface-2 px-1 py-2 text-xs font-semibold text-muted max-md:hidden">
              <span />
              <span>Pesanan</span>
              <span>Produk & pembeli</span>
              <span className="text-right">Total</span>
              <span className="pl-4">Status</span>
              <span>Pengiriman</span>
            </div>
            {ORDERS.map((o) => (
              <div
                key={o.id}
                className={`grid gap-x-2 border-b border-border px-1 py-2.5 last:border-b-0 max-md:grid-cols-[1.75rem_minmax(0,1fr)_auto] max-md:gap-y-2 max-md:[grid-template-areas:'cb_ord_st'_'cb_items_items'_'cb_ship_tot'] md:grid-cols-[2rem_1.3fr_1.6fr_0.9fr_0.9fr_1fr] ${
                  o.selected ? "bg-primary-soft/60" : ""
                }`}
              >
                <span className="flex justify-center pt-0.5 max-md:[grid-area:cb]">
                  <span
                    className={`grid size-4 place-items-center rounded-[3px] border ${
                      o.selected ? "border-primary bg-primary text-on-primary" : "border-border-strong bg-surface"
                    }`}
                  >
                    {o.selected && (
                      <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M2.5 6.2 5 8.5l4.5-5" />
                      </svg>
                    )}
                  </span>
                </span>
                <div className="min-w-0 max-md:[grid-area:ord]">
                  <ChannelBadge channel={o.channel} />
                  <div className="code mt-1 truncate font-medium text-fg">{o.id}</div>
                  <div className="truncate text-xs text-muted">
                    {o.store} · hari ini {o.time}
                  </div>
                </div>
                <div className="min-w-0 max-md:[grid-area:items]">
                  {o.items.map((i) => (
                    <div key={i.name}>
                      <span>{i.name}</span> <span className="whitespace-nowrap text-muted">× {i.qty}</span>
                      {i.sku ? (
                        <div className="code text-muted">{i.sku}</div>
                      ) : (
                        <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-danger">
                          <TriangleAlert className="size-3.5" />
                          SKU belum di-mapping
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="mt-1 inline-flex items-center gap-1 text-xs text-muted">
                    <User className="size-3.5" />
                    {o.buyer}
                  </div>
                </div>
                <div className="text-right whitespace-nowrap tabular-nums max-md:self-end max-md:[grid-area:tot]">
                  <div className="font-semibold">{rupiah(o.total)}</div>
                  <div className="text-xs text-muted">ongkir {rupiah(o.shipping)}</div>
                </div>
                <div className="md:pl-4 max-md:text-right max-md:[grid-area:st]">
                  <StatusBadge status={o.status} />
                </div>
                <div className="min-w-0 text-xs max-md:[grid-area:ship]">
                  <div className="font-medium text-fg">{o.courier}</div>
                  <div className="code text-muted">{o.resi ?? <span className="font-sans">Resi belum ada</span>}</div>
                  <div className="text-muted">{o.warehouse}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Bulk action bar: in the app it floats over the list once rows are ticked. */}
          <div className="mt-4 flex w-fit max-w-full flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2 pl-3 shadow-lg">
            <span className="mr-1 text-xs font-semibold">2 pesanan dipilih</span>
            <FakeButton primary>
              <Truck className="size-3.5" />
              Atur pengiriman
            </FakeButton>
            <FakeButton>
              <Printer className="size-3.5" />
              Cetak label
            </FakeButton>
            <span className="max-sm:hidden">
              <FakeButton>
                <ClipboardList className="size-3.5" />
                Picking list
              </FakeButton>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Problem: the last unit sold on one channel, still live on two      */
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
    <div className={`min-w-0 rounded-lg border px-2.5 py-2 sm:px-3 sm:py-2.5 ${accent ? "border-primary bg-primary-soft" : "border-border bg-surface"}`}>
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

      <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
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
              <span className="shrink-0 rounded-sm bg-success-soft px-1.5 py-0.5 text-xs font-medium text-success">Terpetakan</span>
            ) : (
              <span className="shrink-0 rounded-sm bg-danger-soft px-1.5 py-0.5 text-xs font-medium text-danger">Belum di-mapping</span>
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

/* ------------------------------------------------------------------ */
/* Profit report                                                       */
/* ------------------------------------------------------------------ */

export function ReportMock() {
  // Laba kotor = omzet - biaya platform - HPP, the same formula as the Laporan page.
  const rows: { channel: Channel; omzet: number; fee: number; hpp: number }[] = [
    { channel: "shopee", omzet: 4128000, fee: 330240, hpp: 2064000 },
    { channel: "tiktok", omzet: 3245000, fee: 243375, hpp: 1590000 },
    { channel: "tokopedia", omzet: 1890000, fee: 141750, hpp: 930000 },
  ];
  return (
    <div aria-hidden className="card overflow-hidden select-none">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Per toko</span>
          <span className="block text-xs text-muted">1 sampai 12 November</span>
        </span>
        <FakeButton>
          <Download className="size-3.5" />
          Export CSV
        </FakeButton>
      </div>
      <div className="text-[13px] tabular-nums">
        <div className="grid grid-cols-[minmax(0,1.2fr)_1fr_1fr] gap-x-3 border-b border-border bg-surface-2 px-4 py-2 text-xs font-semibold text-muted sm:grid-cols-[minmax(0,1.2fr)_1fr_1fr_1fr_1fr]">
          <span>Toko</span>
          <span className="text-right">Omzet</span>
          <span className="text-right max-sm:hidden">Biaya platform</span>
          <span className="text-right max-sm:hidden">HPP</span>
          <span className="text-right">Laba kotor</span>
        </div>
        {rows.map((r) => (
          <div
            key={r.channel}
            className="grid grid-cols-[minmax(0,1.2fr)_1fr_1fr] items-center gap-x-3 border-b border-border px-4 py-2.5 last:border-b-0 sm:grid-cols-[minmax(0,1.2fr)_1fr_1fr_1fr_1fr]"
          >
            <ChannelBadge channel={r.channel} />
            <span className="text-right whitespace-nowrap">{rupiah(r.omzet)}</span>
            <span className="text-right whitespace-nowrap text-muted max-sm:hidden">{rupiah(r.fee)}</span>
            <span className="text-right whitespace-nowrap text-muted max-sm:hidden">{rupiah(r.hpp)}</span>
            <span className="text-right font-semibold whitespace-nowrap">{rupiah(r.omzet - r.fee - r.hpp)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
