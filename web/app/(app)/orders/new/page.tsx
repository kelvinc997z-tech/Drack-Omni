import { ManualOrderForm, type ProductOption } from "@/components/fulfilment/manual-order-form";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { listTags } from "@/lib/fulfilment/common";

export default async function NewManualOrderPage() {
  await requireAccess("orders.process");
  const db = await getDB();
  const products: ProductOption[] = db.products
    .map((p) => ({
      sku: p.sku,
      name: p.name,
      price: p.price,
      free: Object.fromEntries(db.warehouses.map((w) => {
        const r = db.stock.find((s) => s.sku === p.sku && s.warehouseId === w.id);
        return [w.id, r ? Math.max(0, r.onHand - r.reserved) : 0];
      })),
    }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
  return (
    <>
      <PageHeader
        title="Pesanan manual"
        subtitle="Catat penjualan dari WhatsApp, Instagram atau toko offline. Stok dan status mengikuti alur yang sama dengan pesanan marketplace."
        back={{ href: "/orders", label: "Kembali ke pesanan" }}
      />
      <ManualOrderForm products={products} warehouses={db.warehouses} tags={listTags(db)} defaultWarehouseId={db.settings.defaultWarehouseId} />
    </>
  );
}
