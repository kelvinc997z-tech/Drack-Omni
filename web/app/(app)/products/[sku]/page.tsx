import { Copy } from "lucide-react";
import { notFound } from "next/navigation";
import { copyListingAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ProductForm } from "@/components/product-form";
import { Card, CardLink, ChannelBadge, Empty, PageHeader, ProductThumb, Stat } from "@/components/ui";
import { getDB } from "@/lib/data";
import { pushQty, stockOf } from "@/lib/erp";
import { dateTime, number, rupiah } from "@/lib/format";

export default async function ProductDetail({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const db = await getDB();
  const p = db.products.find((x) => x.sku === decodeURIComponent(sku));
  if (!p) notFound();
  const s = stockOf(db, p.sku);
  const listings = db.listings.filter((l) => l.sku === p.sku);
  const storesWithout = db.stores.filter((st) => !listings.some((l) => l.storeId === st.id));
  const movements = db.movements.filter((m) => m.sku === p.sku).slice(-15).reverse();

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={<span className="code">{p.sku}</span>}
        back={{ href: "/products", label: "Semua produk" }}
        leading={<ProductThumb name={p.name} size="lg" />}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Stok fisik" value={number(s.onHand)} />
        <Stat label="Dipesan (reserved)" value={number(s.reserved)} />
        <Stat label="Tersedia" value={number(s.available)} tone={s.available === 0 ? "danger" : s.available <= db.settings.lowStockThreshold ? "warn" : "good"} />
        <Stat label="Dikirim ke marketplace" value={number(pushQty(db, p.sku))} hint={`${db.settings.stockPushPercent}% dari stok tersedia`} />
      </div>

      <Card title="Data produk" className="mt-4"><ProductForm product={p} /></Card>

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
            <ActionForm action={copyListingAction} className="flex flex-wrap items-end gap-2 border-t border-border p-4 md:p-5">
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
        <Card title="Stok per gudang" actions={<CardLink href={`/inventory?sku=${encodeURIComponent(p.sku)}`}>Sesuaikan stok</CardLink>}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Gudang</th><th className="num">Fisik</th><th className="num">Dipesan</th><th className="num">Tersedia</th></tr></thead>
              <tbody>
                {db.warehouses.map((w) => {
                  const r = db.stock.find((x) => x.sku === p.sku && x.warehouseId === w.id) ?? { onHand: 0, reserved: 0 };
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
