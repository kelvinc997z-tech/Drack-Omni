import { ArrowRight, Download, Search, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { copyListingAction, importListingsAction, mapListingAction, toggleListingAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, ChannelBadge, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { pushQty } from "@/lib/erp";
import { MARKETPLACE_MODE } from "@/lib/marketplaces";
import { dateTime, number, rupiah } from "@/lib/format";
import { ScrollTabs } from "@/components/scroll-tabs";

export default async function ListingsPage({ searchParams }: { searchParams: Promise<{ store?: string; filter?: string; q?: string }> }) {
  const { store = "", filter = "", q = "" } = await searchParams;
  const db = await getDB();
  const { role } = await requireAccess("products.view");
  // Live mode: listings come from the marketplaces ("Impor listing"), one per variant.
  const importStores = MARKETPLACE_MODE === "live" && can(role, "products.edit") ? db.stores.filter((s) => s.status === "connected") : [];
  const listings = db.listings.filter(
    (l) => (!store || l.storeId === store) && (filter !== "unmapped" || !l.sku) && (filter !== "outofsync" || (l.sku && l.stock !== pushQty(db, l.sku))) && (!q || `${l.title} ${l.sku} ${l.externalItemId}`.toLowerCase().includes(q.toLowerCase())),
  );
  const unmapped = db.listings.filter((l) => !l.sku).length;
  const hasFilters = Boolean(store || filter || q);
  const canAi = can(role, "ai.use") && can(role, "products.edit");

  return (
    <>
      <PageHeader
        title="Listing Marketplace"
        subtitle="Hubungkan setiap listing ke master SKU agar stok ikut tersinkron otomatis."
        actions={
          <ScrollTabs label="Kondisi listing" activeKey={filter} className="max-w-full py-0.5">
            <ul className="seg">
              {[
                { v: "", label: "Semua" },
                { v: "unmapped", label: "Belum di-mapping", n: unmapped },
                { v: "outofsync", label: "Stok belum sinkron" },
              ].map(({ v, label, n }) => {
                const p = new URLSearchParams();
                if (store) p.set("store", store);
                if (q) p.set("q", q);
                if (v) p.set("filter", v);
                return (
                  <li key={v || "all"}>
                    <Link href={`/listings${p.size ? `?${p}` : ""}`} aria-current={filter === v ? "page" : undefined} className="seg-item">
                      {label}
                      {n !== undefined && <span className={`seg-count ${n > 0 && filter !== v ? "text-danger!" : ""}`}>{number(n)}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </ScrollTabs>
        }
      />

      {unmapped > 0 && filter !== "unmapped" && (
        <div role="note" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-danger/25 bg-danger-soft px-4 py-3 text-sm md:px-5">
          <TriangleAlert aria-hidden className="size-4 shrink-0 text-danger" />
          <p className="flex-1 text-fg">
            <b className="font-semibold">{number(unmapped)} listing belum di-mapping.</b> Stoknya tidak ikut sinkron dan pesanannya tidak memotong stok.
          </p>
          <Link href="/listings?filter=unmapped" className="btn-sm btn">Tampilkan</Link>
          {canAi && <Link href="/ai/mapping" className="btn-sm btn">Minta AI mencarikan SKU</Link>}
        </div>
      )}
      {unmapped > 0 && filter === "unmapped" && canAi && (
        <p className="mb-4 text-sm text-muted">
          Banyak yang belum di-mapping? <Link href="/ai/mapping" className="font-semibold text-primary underline">Minta AI mencarikan master SKU-nya</Link>. Anda memeriksa dan menerima setiap saran.
        </p>
      )}

      {importStores.length > 0 && (
        <ActionForm action={importListingsAction} inlineError className="mb-4 flex flex-wrap items-center gap-2">
          <label htmlFor="ls-import-store" className="sr-only">Toko yang diimpor</label>
          <select id="ls-import-store" name="storeId" defaultValue={store && importStores.some((s) => s.id === store) ? store : importStores[0].id} className="input max-md:flex-1">
            {importStores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <SubmitButton className="btn" icon={<Download aria-hidden className="size-4" />}>Impor listing</SubmitButton>
          <p className="w-full text-xs text-muted">Tarik semua produk aktif beserta variannya. Seller SKU yang sama dengan master SKU langsung di-mapping.</p>
        </ActionForm>
      )}

      <form action="/listings" className="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label="Filter listing">
        <div className="relative min-w-0 flex-1 basis-full sm:basis-64 md:max-w-sm">
          <label htmlFor="ls-q" className="sr-only">Cari listing</label>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input id="ls-q" name="q" type="search" defaultValue={q} placeholder="Cari judul / SKU / ID…" className="input w-full pl-9" />
        </div>
        <div className="min-w-0 max-md:flex-1">
          <label htmlFor="ls-store" className="sr-only">Toko</label>
          <select id="ls-store" name="store" defaultValue={store} className="input w-full">
            <option value="">Semua toko</option>
            {db.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <input type="hidden" name="filter" value={filter} />
        <button className="btn-soft">Filter</button>
        {hasFilters && <Link href="/listings" className="btn-ghost">Reset</Link>}
      </form>

      <Card title={`${number(listings.length)} listing`} description="Baris merah belum punya master SKU. Panah menunjukkan stok yang akan dikirim saat sinkron berikutnya.">
        {listings.length === 0 ? (
          <Empty
            title={hasFilters ? "Tidak ada listing yang cocok" : "Belum ada listing"}
            action={hasFilters ? <Link href="/listings" className="btn">Hapus filter</Link> : <Link href="/stores" className="btn">Buka Toko Terhubung</Link>}
          >
            {hasFilters ? "Coba kata kunci atau filter lain." : "Listing muncul setelah toko marketplace terhubung dan tersinkron."}
          </Empty>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="table">
              <thead><tr><th>Toko</th><th>Listing</th><th className="num">Harga</th><th className="num">Stok toko</th><th>Master SKU</th><th>Aksi</th></tr></thead>
              <tbody>
                {listings.map((l) => {
                  const st = db.stores.find((x) => x.id === l.storeId);
                  const target = l.sku ? pushQty(db, l.sku) : null;
                  const otherStores = db.stores.filter((s) => s.id !== l.storeId);
                  return (
                    <tr key={l.id} className={!l.sku ? "[&>td]:bg-danger-soft/50" : ""}>
                      <td className="whitespace-nowrap">
                        {st && <ChannelBadge channel={st.channel} />}
                        <div className="mt-0.5 text-xs text-muted">{st?.name}</div>
                      </td>
                      <td className="min-w-48">
                        <div className={l.status === "inactive" ? "text-muted line-through" : ""}>{l.title}</div>
                        <div className="code text-muted">
                          ID {l.externalItemId}
                          {l.externalModelId && <> · varian {l.externalModelId}</>}
                          {l.sellerSku && <> · {l.sellerSku}</>}
                          {l.status === "inactive" && <span className="ml-1.5 font-sans no-underline">· nonaktif</span>}
                        </div>
                      </td>
                      <td className="num">{rupiah(l.price)}</td>
                      <td className="num">
                        <span className="inline-flex items-center gap-1">
                          {number(l.stock)}
                          {target !== null && target !== l.stock && (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-warning">
                              <ArrowRight aria-hidden className="size-3" />
                              <span className="sr-only">akan menjadi</span>
                              {number(target)}
                            </span>
                          )}
                        </span>
                        <div className="text-xs text-muted">{l.lastSyncedAt ? dateTime(l.lastSyncedAt) : "Belum sinkron"}</div>
                      </td>
                      <td>
                        <ActionForm action={mapListingAction} className="flex gap-1.5">
                          <input type="hidden" name="listingId" value={l.id} />
                          <label htmlFor={`map-${l.id}`} className="sr-only">Master SKU untuk {l.title}</label>
                          <select id={`map-${l.id}`} name="sku" defaultValue={l.sku ?? ""} className="input max-w-52 md:min-h-8 md:text-xs">
                            <option value="">Belum di-mapping</option>
                            {db.products.map((p) => <option key={p.sku} value={p.sku}>{p.sku}</option>)}
                          </select>
                          <SubmitButton className="btn btn-sm">Simpan</SubmitButton>
                        </ActionForm>
                      </td>
                      <td>
                        <div className="flex gap-1.5">
                          <ActionForm action={toggleListingAction}>
                            <input type="hidden" name="listingId" value={l.id} />
                            <input type="hidden" name="status" value={l.status === "active" ? "inactive" : "active"} />
                            <SubmitButton className="btn btn-sm">{l.status === "active" ? "Nonaktifkan" : "Aktifkan"}</SubmitButton>
                          </ActionForm>
                          {otherStores.length > 0 && (
                            <ActionForm action={copyListingAction} className="flex gap-1.5">
                              <input type="hidden" name="listingId" value={l.id} />
                              <label htmlFor={`copy-${l.id}`} className="sr-only">Toko tujuan</label>
                              <select id={`copy-${l.id}`} name="targetStoreId" className="input w-36 md:min-h-8 md:text-xs">
                                {otherStores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                              </select>
                              <SubmitButton className="btn btn-sm">Salin</SubmitButton>
                            </ActionForm>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
