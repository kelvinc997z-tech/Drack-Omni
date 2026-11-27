import { Bot, ChevronLeft, ChevronRight, Plus, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { pullOrdersAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { OrdersTable, type OrderRow } from "@/components/orders-table";
import { PageHeader } from "@/components/ui";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { listTags, MANUAL_STORE_ID, orderChannel, orderStoreName } from "@/lib/fulfilment/common";
import { number, STATUS_LABEL } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";
import { ScrollTabs } from "@/components/scroll-tabs";

const TABS: (OrderStatus | "all")[] = ["all", "unpaid", "to_process", "ready_to_ship", "shipped", "completed", "cancelled"];
const PAGE_SIZE = 50;

const EMPTY_HINT: Record<OrderStatus | "all", string> = {
  all: "Tarik pesanan terbaru untuk mengambil pesanan dari semua toko yang terhubung.",
  unpaid: "Pesanan yang menunggu pembayaran pembeli muncul di sini.",
  to_process: "Tidak ada pesanan yang menunggu diatur pengirimannya. Pesanan baru masuk saat Anda menarik pesanan.",
  ready_to_ship: "Pesanan yang sudah diatur pengirimannya dan menunggu kurir muncul di sini.",
  shipped: "Pesanan yang sudah diserahkan ke kurir muncul di sini.",
  completed: "Pesanan yang sudah diterima pembeli muncul di sini.",
  cancelled: "Tidak ada pesanan yang dibatalkan.",
};

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const db = await getDB();
  const access = await getAccess();
  const canAgent = can(access?.role, "ai.use") && can(access?.role, "orders.process");
  const status = (sp.status ?? "to_process") as OrderStatus | "all";
  const storeId = sp.store ?? "";
  const tagId = sp.tag ?? "";
  const tags = listTags(db);
  const q = (sp.q ?? "").toLowerCase();
  const page = Math.max(1, Number(sp.page) || 1);

  const base = db.orders.filter(
    (o) =>
      (!storeId || o.storeId === storeId) &&
      (!tagId || (o.tags ?? []).includes(tagId)) &&
      (!q || [o.externalOrderId, o.buyerName, o.buyerPhone ?? "", o.trackingNo ?? "", ...o.items.map((i) => `${i.name} ${i.sku}`)].join(" ").toLowerCase().includes(q)),
  );
  const count = (s: OrderStatus | "all") => (s === "all" ? base.length : base.filter((o) => o.status === s).length);
  const filtered = base.filter((o) => status === "all" || o.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const rows: OrderRow[] = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((o) => {
    return {
      ...o,
      storeName: orderStoreName(db, o),
      channel: orderChannel(db, o),
      warehouseName: db.warehouses.find((w) => w.id === o.warehouseId)?.name ?? o.warehouseId,
    };
  });

  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status, store: storeId, tag: tagId, q: sp.q, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/orders?${p}`;
  };
  const hasFilters = Boolean(storeId || tagId || sp.q);
  const statusName = status === "all" ? "Semua" : STATUS_LABEL[status];
  const first = filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const last = Math.min(page * PAGE_SIZE, filtered.length);

  return (
    <>
      <PageHeader
        title="Pesanan"
        subtitle="Pesanan Shopee, TikTok Shop, Tokopedia dan penjualan manual dalam satu tempat"
        actions={
          <>
            {canAgent && (
              <Link href="/ai" className="btn" title="AI membaca antrean dan mengusulkan langkah per pesanan. Tidak ada yang berubah sebelum Anda setujui.">
                <Bot aria-hidden className="size-4" />
                Minta AI mengusulkan proses
              </Link>
            )}
            <Link href="/orders/new" className="btn">
              <Plus aria-hidden className="size-4" />
              Pesanan manual
            </Link>
            <ActionForm action={pullOrdersAction}>
              <SubmitButton icon={<RefreshCw aria-hidden className="size-4" />}>Tarik pesanan terbaru</SubmitButton>
            </ActionForm>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {filtered.length ? `${number(first)}–${number(last)} dari ${number(filtered.length)} pesanan` : "0 pesanan"}
          {hasFilters ? " (difilter)" : ""}
        </p>
        <ScrollTabs label="Status pesanan" activeKey={status} className="-mx-4 max-w-[calc(100%+2rem)] px-4 py-0.5 md:mx-0 md:max-w-full md:px-0">
          <ul className="seg">
            {TABS.map((t) => {
              const active = status === t;
              const n = count(t);
              return (
                <li key={t}>
                  <Link href={link({ status: t, page: undefined })} aria-current={active ? "page" : undefined} className="seg-item">
                    {t === "all" ? "Semua" : STATUS_LABEL[t]}
                    <span className={`seg-count ${t === "to_process" && n > 0 && !active ? "text-warning!" : ""}`}>{number(n)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </ScrollTabs>
      </div>

      <OrdersTable
        toolbar={
          <form className="flex flex-wrap items-center gap-2" action="/orders" role="search" aria-label="Filter pesanan">
            <input type="hidden" name="status" value={status} />
            <div className="relative min-w-0 flex-1 basis-full sm:basis-64 md:max-w-sm">
              <label htmlFor="orders-q" className="sr-only">Cari pesanan</label>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input id="orders-q" name="q" type="search" defaultValue={sp.q} placeholder="Cari no. pesanan, pembeli, SKU, resi…" className="input w-full pl-9" />
            </div>
            <div className="min-w-0 max-md:flex-1 max-md:basis-40 md:w-56">
              <label htmlFor="orders-store" className="sr-only">Toko</label>
              <select id="orders-store" name="store" defaultValue={storeId} className="input w-full">
                <option value="">Semua toko</option>
                {db.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                <option value={MANUAL_STORE_ID}>Pesanan manual</option>
              </select>
            </div>
            {tags.length > 0 && (
              <div className="min-w-0 max-md:flex-1 max-md:basis-40 md:w-40">
                <label htmlFor="orders-tag" className="sr-only">Tag</label>
                <select id="orders-tag" name="tag" defaultValue={tagId} className="input w-full">
                  <option value="">Semua tag</option>
                  {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            )}
            <button className="btn-soft">Filter</button>
            {hasFilters && (
              <Link href={link({ store: undefined, tag: undefined, q: undefined, page: undefined })} className="btn-ghost">
                Reset
              </Link>
            )}
          </form>
        }
        rows={rows}
        tags={tags}
        warehouses={db.warehouses}
        emptyTitle={hasFilters ? "Tidak ada pesanan yang cocok" : `Tidak ada pesanan "${statusName}"`}
        emptyHint={hasFilters ? "Coba kata kunci lain atau hapus filter toko dan tag." : EMPTY_HINT[status] ?? EMPTY_HINT.all}
        resetHref={hasFilters ? link({ store: undefined, tag: undefined, q: undefined, page: undefined }) : undefined}
      />

      {pages > 1 && (
        <nav aria-label="Halaman" className="mt-4 flex items-center justify-between gap-2 text-sm md:justify-end">
          {page > 1 ? (
            <Link className="btn" href={link({ page: String(page - 1) })}>
              <ChevronLeft aria-hidden className="size-4" />
              Sebelumnya
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted tabular-nums">Halaman {page} dari {pages}</span>
          {page < pages ? (
            <Link className="btn" href={link({ page: String(page + 1) })}>
              Berikutnya
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
