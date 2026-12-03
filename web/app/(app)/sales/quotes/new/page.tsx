import { QuoteForm } from "@/components/sales/quote-form";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { addDays } from "@/lib/sales/invoices";
import { salesList, taxOf } from "@/lib/sales/store";

export const metadata = { title: "Buat penawaran | Drack Omni" };

export default async function NewQuotePage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const { role } = await requireAccess("quotes.manage");
  const sp = await searchParams;
  const db = await getDB();
  const groups = new Map(salesList(db, "groups").map((g) => [g.id, g]));
  const customers = salesList(db, "customers")
    .map((c) => ({ id: c.id, name: c.name, group: c.groupId ? (groups.get(c.groupId)?.name ?? "") : "", pricelistId: c.groupId ? (groups.get(c.groupId)?.pricelistId ?? null) : null }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const products = db.products
    .map((p) => ({ sku: p.sku, name: p.name, price: p.price, free: Object.fromEntries(db.warehouses.map((w) => { const r = db.stock.find((s) => s.sku === p.sku && s.warehouseId === w.id); return [w.id, r ? Math.max(0, r.onHand - r.reserved) : 0]; })) }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
  const t = taxOf(db);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return (
    <>
      <PageHeader title="Buat penawaran" subtitle="Pilih pelanggan dulu: harga per barang mengikuti daftar harga grupnya." back={{ href: "/sales/quotes", label: "Semua penawaran" }} />
      <QuoteForm
        products={products}
        customers={customers}
        pricelists={salesList(db, "pricelists")}
        warehouses={db.warehouses.map((w) => ({ id: w.id, name: w.name }))}
        defaultWarehouseId={db.settings.defaultWarehouseId}
        defaultCustomer={customers.some((c) => c.id === sp.customer) ? sp.customer! : ""}
        canOverride={can(role, "price.override")}
        tax={t.pkp ? { rate: t.rate, inclusive: t.inclusive } : null}
        defaultValid={addDays(today, 14)}
      />
    </>
  );
}
