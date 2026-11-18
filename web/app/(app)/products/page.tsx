import { Boxes, Layers, Plus, Search } from "lucide-react";
import Link from "next/link";
import { NewBundleForm, NewVariantGroupForm } from "@/components/inventory/catalog-forms";
import { ProductForm } from "@/components/product-form";
import { Card, ChannelBadge, Empty, PageHeader, ProductCell } from "@/components/ui";
import { getDB } from "@/lib/data";
import { stockOf } from "@/lib/erp";
import { number, rupiah } from "@/lib/format";
import { list } from "@/lib/inventory/store";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const db = await getDB();
  const products = db.products.filter((p) => !q || `${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(q.toLowerCase()));
  const threshold = db.settings.lowStockThreshold;
  const groups = list(db, "variantGroups");
  const physical = db.products.filter((p) => !p.bundle?.length);

  return (
    <>
      <PageHeader title="Produk (Master SKU)" subtitle="Satu SKU induk untuk banyak listing di banyak toko. Stok dihitung per SKU." />

      <details className="card group mb-4">
        <summary className="flex min-h-12 list-none items-center gap-2 rounded-lg px-4 text-sm font-semibold text-primary hover:bg-surface-2 md:px-5 [&::-webkit-details-marker]:hidden">
          <Plus aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-45" />
          Tambah produk baru
        </summary>
        <div className="border-t border-border">
          <ProductForm />
        </div>
      </details>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <details className="card group">
          <summary className="flex min-h-12 list-none items-center gap-2 rounded-lg px-4 text-sm font-semibold text-primary hover:bg-surface-2 md:px-5 [&::-webkit-details-marker]:hidden">
            <Layers aria-hidden className="size-4" />
            Produk bervarian baru
            <span className="font-normal text-muted">(ukuran, warna)</span>
          </summary>
          <div className="border-t border-border"><NewVariantGroupForm /></div>
        </details>
        <details className="card group">
          <summary className="flex min-h-12 list-none items-center gap-2 rounded-lg px-4 text-sm font-semibold text-primary hover:bg-surface-2 md:px-5 [&::-webkit-details-marker]:hidden">
            <Boxes aria-hidden className="size-4" />
            Bundle / paket baru
          </summary>
          <div className="border-t border-border"><NewBundleForm products={physical} /></div>
        </details>
      </div>

      {groups.length > 0 && !q && (
        <Card title="Produk bervarian" description="Setiap varian adalah SKU sendiri dengan stok sendiri." className="mb-4">
          <ul className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => {
              const vs = db.products.filter((p) => p.groupId === g.id);
              const avail = vs.reduce((a, p) => a + stockOf(db, p.sku).available, 0);
              return (
                <li key={g.id} className="bg-surface">
                  <Link href={`/products/groups/${g.id}`} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2 md:px-5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{g.name}</span>
                      <span className="block truncate text-xs text-muted">{g.options.map((o) => `${o.name}: ${o.values.join(", ")}`).join(" · ")}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted">
                      <span className="block font-semibold text-fg tabular-nums">{number(avail)} tersedia</span>
                      {number(vs.length)} varian
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card
        title={`${number(products.length)} produk`}
        description={q ? `Hasil pencarian "${q}"` : undefined}
        actions={
          <form action="/products" className="flex w-full gap-2 sm:w-auto" role="search" aria-label="Cari produk">
            <div className="relative flex-1">
              <label htmlFor="p-q" className="sr-only">Cari SKU atau nama produk</label>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input id="p-q" name="q" type="search" defaultValue={q} placeholder="Cari SKU / nama…" className="input w-full pl-9 sm:w-60" />
            </div>
            <button className="btn-soft">Cari</button>
          </form>
        }
      >
        {products.length === 0 ? (
          <Empty
            title={q ? "Tidak ada produk yang cocok" : "Belum ada produk"}
            action={q ? <Link href="/products" className="btn">Tampilkan semua produk</Link> : undefined}
          >
            {q ? "Periksa ejaan SKU atau cari dengan nama produk." : "Tambahkan produk pertama lewat formulir di atas."}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>Kategori</th>
                  <th className="num">HPP</th>
                  <th className="num">Harga</th>
                  <th className="num">Margin</th>
                  <th className="num">Tersedia</th>
                  <th>Listing</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const s = stockOf(db, p.sku);
                  const listings = db.listings.filter((l) => l.sku === p.sku);
                  const margin = p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
                  return (
                    <tr key={p.sku}>
                      <td className="min-w-60"><ProductCell name={p.name} sku={p.sku} href={`/products/${encodeURIComponent(p.sku)}`} /></td>
                      <td className="whitespace-nowrap text-muted">
                        {p.category}
                        {p.bundle?.length ? <span className="ml-1.5 rounded-full bg-primary-soft px-2 py-px text-[11px] font-semibold text-primary">Bundle</span> : null}
                        {p.groupId ? <span className="ml-1.5 rounded-full bg-surface-3 px-2 py-px text-[11px] font-semibold text-neutral-strong">Varian</span> : null}
                      </td>
                      <td className="num">{rupiah(p.cost)}</td>
                      <td className="num">{rupiah(p.price)}</td>
                      <td className={`num ${margin < 0 ? "text-danger" : ""}`}>{margin}%</td>
                      <td className={`num font-semibold ${s.available === 0 ? "text-danger" : s.available <= threshold ? "text-warning" : ""}`}>{number(s.available)}</td>
                      <td>
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {listings.map((l) => {
                            const st = db.stores.find((x) => x.id === l.storeId);
                            return st ? <ChannelBadge key={l.id} channel={st.channel} /> : null;
                          })}
                          {listings.length === 0 && <span className="text-xs text-muted">Belum ada</span>}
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
