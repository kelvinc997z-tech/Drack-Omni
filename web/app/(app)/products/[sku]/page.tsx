import { Copy, PenLine } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { copyListingAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { EditBundleForm } from "@/components/inventory/catalog-forms";
import { ProductForm } from "@/components/product-form";
import { PriceCompareTable } from "@/components/inventory/price-compare";
import { ProductStockSettings } from "@/components/inventory/product-stock-settings";
import { Card, CardLink, ChannelBadge, Empty, PageHeader, ProductCell, ProductThumb, Stat, StatRow } from "@/components/ui";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { pushQty, stockOf } from "@/lib/erp";
import { dateTime, number, rupiah } from "@/lib/format";
import { bundleStock } from "@/lib/inventory/bundles";
import { list } from "@/lib/inventory/store";
import { priceComparison } from "@/lib/inventory/supplier-prices";

export default async function ProductDetail({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const db = await getDB();
  const p = db.products.find((x) => x.sku === decodeURIComponent(sku));
  if (!p) notFound();
  const s = stockOf(db, p.sku);
  const listings = db.listings.filter((l) => l.sku === p.sku);
  const storesWithout = db.stores.filter((st) => !listings.some((l) => l.storeId === st.id));
  const movements = db.movements.filter((m) => m.sku === p.sku).slice(-15).reverse();
  const bundle = p.bundle?.length ? p.bundle : null;
  const group = p.groupId ? list(db, "variantGroups").find((g) => g.id === p.groupId) : undefined;
  const siblings = group ? db.products.filter((x) => x.groupId === group.id) : [];
  const usedIn = db.products.filter((b) => b.bundle?.some((c) => c.sku === p.sku));
  // Supplier prices are purchasing data: shown to roles that can open Purchasing.
  const access = await getAccess();
  const offers = !bundle && can(access?.role, "inventory.adjust") ? priceComparison(db, p.sku) : [];

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="code">{p.sku}</span>
            {bundle && <span className="tag bg-primary-soft text-primary">Bundle</span>}
            {group && <Link href={`/products/groups/${group.id}`} className="tag bg-surface-3 text-neutral-strong hover:text-primary hover:underline">Varian dari {group.name}: {Object.values(p.options ?? {}).join(" / ")}</Link>}
          </span>
        }
        back={{ href: "/products", label: "Semua produk" }}
        leading={<ProductThumb name={p.name} size="lg" />}
        actions={
          can(access?.role, "ai.use") ? (
            <Link href={`/ai/seo?sku=${encodeURIComponent(p.sku)}`} className="btn">
              <PenLine aria-hidden className="size-4" /> Minta AI menulis judul & deskripsi
            </Link>
          ) : undefined
        }
      />
      <StatRow>
        <Stat label="Stok fisik" value={number(s.onHand)} />
        <Stat label="Dipesan (reserved)" value={number(s.reserved)} />
        <Stat label="Tersedia" value={number(s.available)} tone={s.available === 0 ? "danger" : s.available <= db.settings.lowStockThreshold ? "warn" : "good"} />
        <Stat label="Dikirim ke marketplace" value={number(pushQty(db, p.sku))} hint={`${db.settings.stockPushPercent}% dari stok tersedia`} />
      </StatRow>

      <Card title="Data produk" className="mt-4"><ProductForm product={p} /></Card>
      <ProductStockSettings db={db} p={p} role={access?.role} />

      {offers.length > 0 && (
        <Card title="Harga dari pemasok" description={`Termurah ditandai. HPP saat ini ${rupiah(p.cost)}.`} actions={<CardLink href="/purchasing/restock?all=1">Saran restock</CardLink>} className="mt-4">
          <PriceCompareTable offers={offers} hpp={p.cost} />
        </Card>
      )}

      {bundle && (
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
          <Card title="Komponen bundle" description="Stok bundle = paket lengkap yang bisa dirakit. Menjual bundle memesan dan mengurangi stok komponennya.">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Komponen</th><th className="num">Per bundle</th><th className="num">Tersedia</th><th className="num">Cukup untuk</th></tr></thead>
                <tbody>
                  {bundle.map((c) => {
                    const cp = db.products.find((x) => x.sku === c.sku);
                    const cs = stockOf(db, c.sku);
                    const kits = Math.floor(cs.available / c.qty);
                    return (
                      <tr key={c.sku}>
                        <td className="min-w-48"><ProductCell name={cp?.name ?? c.sku} sku={c.sku} href={`/products/${encodeURIComponent(c.sku)}`} thumb={false} /></td>
                        <td className="num">× {number(c.qty)}</td>
                        <td className="num">{number(cs.available)}</td>
                        <td className={`num font-semibold ${kits === s.available ? "text-warning" : ""}`}>{number(kits)} paket</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-border px-4 py-3 text-xs text-muted md:px-5">Komponen bertanda kuning yang membatasi stok bundle. HPP bundle ({rupiah(p.cost)}) mengikuti HPP komponen.</p>
          </Card>
          <Card title="Ubah komponen"><EditBundleForm product={p} products={db.products.filter((x) => !x.bundle?.length)} /></Card>
        </div>
      )}

      {group && (
        <Card title={`Varian ${group.name}`} description="Setiap varian punya SKU dan stok sendiri." actions={<CardLink href={`/products/groups/${group.id}`}>Kelola varian</CardLink>} className="mt-4">
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr>{group.options.map((o) => <th key={o.name}>{o.name}</th>)}<th>SKU</th><th className="num">Harga</th><th className="num">Tersedia</th></tr></thead>
              <tbody>
                {siblings.map((v) => {
                  const vs = stockOf(db, v.sku);
                  const me = v.sku === p.sku;
                  return (
                    <tr key={v.sku} aria-current={me ? "true" : undefined} className={me ? "[&>td]:bg-primary-soft/70" : ""}>
                      {group.options.map((o) => <td key={o.name}>{v.options?.[o.name] ?? "-"}</td>)}
                      <td><Link href={`/products/${encodeURIComponent(v.sku)}`} className="code text-primary hover:underline">{v.sku}</Link></td>
                      <td className="num">{rupiah(v.price)}</td>
                      <td className={`num font-semibold ${vs.available === 0 ? "text-danger" : ""}`}>{number(vs.available)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {usedIn.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Dipakai di bundle:{" "}
          {usedIn.map((b, i) => (
            <span key={b.sku}>{i > 0 && ", "}<Link href={`/products/${encodeURIComponent(b.sku)}`} className="text-primary hover:underline">{b.name}</Link></span>
          ))}
          . Perubahan stok SKU ini ikut mengubah stok bundle tersebut.
        </p>
      )}

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <Card title="Listing di marketplace" description={`${listings.length} listing terhubung ke SKU ini`}>
          {listings.length === 0 ? (
            <Empty title="Belum ada listing" action={<CardLink href="/listings?filter=unmapped">Mapping listing ke SKU ini</CardLink>}>
              Hubungkan listing dari halaman Listing Marketplace agar stok SKU ini ikut tersinkron.
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Toko</th><th>Listing</th><th className="num">Harga</th><th className="num">Stok di toko</th></tr></thead>
                <tbody>
                  {listings.map((l) => {
                    const st = db.stores.find((x) => x.id === l.storeId);
                    return (
                      <tr key={l.id}>
                        <td className="whitespace-nowrap">{st && <ChannelBadge channel={st.channel} />}<div className="mt-0.5 text-xs text-muted">{st?.name}</div></td>
                        <td className="min-w-48">{l.title}<div className="text-xs text-muted"><span className="code">ID {l.externalItemId}</span> · {l.status === "active" ? "aktif" : "nonaktif"}</div></td>
                        <td className="num">{rupiah(l.price)}</td>
                        <td className="num">{number(l.stock)}<div className="text-xs text-muted">{l.lastSyncedAt ? dateTime(l.lastSyncedAt) : "Belum sinkron"}</div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {listings.length > 0 && storesWithout.length > 0 && (
            <ActionForm action={copyListingAction} inlineError className="flex flex-wrap items-end gap-2 border-t border-border p-4 md:p-5">
              <input type="hidden" name="listingId" value={listings[0].id} />
              <div className="min-w-0 flex-1 sm:flex-none">
                <label htmlFor="copy-target" className="label">Salin listing ke toko lain</label>
                <select id="copy-target" name="targetStoreId" className="input w-full">
                  {storesWithout.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                </select>
              </div>
              <SubmitButton className="btn" icon={<Copy aria-hidden className="size-4" />}>Salin listing</SubmitButton>
            </ActionForm>
          )}
        </Card>
        <Card title="Stok per gudang" actions={bundle ? undefined : <CardLink href={`/inventory?sku=${encodeURIComponent(p.sku)}`}>Sesuaikan stok</CardLink>}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Gudang</th><th className="num">Fisik</th><th className="num">Dipesan</th><th className="num">Tersedia</th></tr></thead>
              <tbody>
                {db.warehouses.map((w) => {
                  const r = bundle ? bundleStock(db, bundle, w.id) : db.stock.find((x) => x.sku === p.sku && x.warehouseId === w.id) ?? { onHand: 0, reserved: 0 };
                  return (
                    <tr key={w.id}>
                      <td>{w.name} <span className="text-xs text-muted">({w.city})</span></td>
                      <td className="num">{number(r.onHand)}</td>
                      <td className="num">{number(r.reserved)}</td>
                      <td className="num font-semibold">{number(r.onHand - r.reserved)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <h3 className="border-t border-border px-4 pt-4 pb-2 text-xs font-semibold text-muted">Mutasi terakhir</h3>
          {movements.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted">Belum ada mutasi untuk SKU ini.</p>
          ) : (
            <table className="table">
              <caption className="sr-only">Mutasi stok terakhir</caption>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="w-32 text-xs whitespace-nowrap text-muted">{dateTime(m.at)}</td>
                    <td className="text-xs">{m.note}</td>
                    <td className={`num text-xs font-semibold ${m.delta >= 0 ? "text-success" : "text-danger"}`}>{m.delta >= 0 ? "+" : "−"}{number(Math.abs(m.delta))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
