import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { ProductForm } from "@/components/product-form";
import { Card, ChannelBadge, Empty, PageHeader, ProductCell } from "@/components/ui";
import { getDB } from "@/lib/data";
import { stockOf } from "@/lib/erp";
import { number, rupiah } from "@/lib/format";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const db = await getDB();
  const products = db.products.filter((p) => !q || `${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(q.toLowerCase()));
  const threshold = db.settings.lowStockThreshold;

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
                      <td className="whitespace-nowrap text-muted">{p.category}</td>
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
