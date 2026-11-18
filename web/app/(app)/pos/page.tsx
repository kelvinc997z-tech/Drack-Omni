import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { bundleOf, bundleStock } from "@/lib/inventory/bundles";
import { freeStock } from "@/lib/pos/sale";
import { PosTerminal, type PosProduct } from "./pos-terminal";

export const metadata = { title: "Kasir (POS) | Drack Omni" };

export default async function PosPage() {
  await requireAccess("pos.use");
  const db = await getDB();
  const products: PosProduct[] = db.products
    .map((p) => {
      const bundle = bundleOf(db, p.sku);
      const stock = Object.fromEntries(db.warehouses.map((w) => [w.id, Math.max(0, bundle ? bundleStock(db, bundle, w.id).available : freeStock(db, p.sku, w.id))]));
      return { sku: p.sku, name: p.name, price: p.price, category: p.category, barcode: p.barcode ?? "", stock };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const todaySales = db.orders.filter((o) => o.pos && new Date(o.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }) === today);

  return (
    <>
      <PageHeader title="Kasir (POS)" subtitle="Jual langsung di toko fisik. Stok outlet terpotong saat transaksi selesai dan listing marketplace ikut disinkronkan." />
      <PosTerminal
        products={products}
        warehouses={db.warehouses.map((w) => ({ id: w.id, name: `${w.name} (${w.city})` }))}
        defaultWarehouseId={db.settings.defaultWarehouseId}
        today={{ count: todaySales.length, total: todaySales.reduce((a, o) => a + o.total, 0) }}
      />
    </>
  );
}
