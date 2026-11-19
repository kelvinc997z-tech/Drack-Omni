import { Plus, Save, Truck } from "lucide-react";
import { saveSupplierAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, PageHeader } from "@/components/ui";
import { getDB } from "@/lib/data";
import { number } from "@/lib/format";
import { list } from "@/lib/inventory/store";
import type { Product, Supplier } from "@/lib/types";

function SupplierForm({ supplier, products }: { supplier?: Supplier; products: Product[] }) {
  const k = supplier?.id ?? "new";
  const id = (f: string) => `${k}-${f}`;
  return (
    <ActionForm action={saveSupplierAction} inlineError className="grid gap-3 p-4 sm:grid-cols-2 md:p-5">
      {supplier && <input type="hidden" name="id" value={supplier.id} />}
      <div className="sm:col-span-2">
        <label htmlFor={id("name")} className="label">Nama pemasok</label>
        <input id={id("name")} name="name" required defaultValue={supplier?.name} className="input w-full" />
      </div>
      <div>
        <label htmlFor={id("contact")} className="label">Nama kontak</label>
        <input id={id("contact")} name="contact" defaultValue={supplier?.contact} className="input w-full" />
      </div>
      <div>
        <label htmlFor={id("phone")} className="label">Telepon / WhatsApp</label>
        <input id={id("phone")} name="phone" type="tel" defaultValue={supplier?.phone} className="input w-full" />
      </div>
      <div>
        <label htmlFor={id("email")} className="label">Email</label>
        <input id={id("email")} name="email" type="email" defaultValue={supplier?.email} className="input w-full" />
      </div>
      <div>
        <label htmlFor={id("lead")} className="label">Lead time (hari)</label>
        <input id={id("lead")} name="leadTimeDays" type="number" inputMode="numeric" min={0} max={365} required defaultValue={supplier?.leadTimeDays ?? 7} className="input w-full" />
        <p className="hint">Dari PO dikirim sampai barang tiba. Dipakai untuk saran restock.</p>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={id("note")} className="label">Catatan</label>
        <input id={id("note")} name="note" defaultValue={supplier?.note} className="input w-full" placeholder="Minimal order, termin bayar" />
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="label">SKU yang dipasok</legend>
        <p className="hint mb-2">Pemasok utama untuk SKU ini di saran restock.</p>
        <div className="grid max-h-56 gap-x-4 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2">
          {products.map((p) => (
            <label key={p.sku} className="flex min-h-11 items-center gap-2 rounded-sm px-1 text-sm hover:bg-surface-2 md:min-h-8">
              <input type="checkbox" name="skus" value={p.sku} defaultChecked={supplier?.skus.includes(p.sku)} className="size-4 accent-primary" />
              <span className="min-w-0 truncate"><span className="code">{p.sku}</span> <span className="text-muted">{p.name}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end sm:col-span-2">
        <SubmitButton className={supplier ? "btn" : "btn-primary"} icon={supplier ? <Save aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}>{supplier ? "Simpan pemasok" : "Tambah pemasok"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export default async function SuppliersPage() {
  const db = await getDB();
  const suppliers = list(db, "suppliers");
  const pos = list(db, "purchaseOrders");
  const products = db.products.filter((p) => !p.bundle?.length);

  return (
    <>
      <PageHeader title="Pemasok" subtitle="Data kontak, lead time, dan SKU yang dipasok tiap pemasok." />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <Card title={`${number(suppliers.length)} pemasok`} className="xl:col-span-2">
          {suppliers.length === 0 ? (
            <Empty icon={<Truck aria-hidden />} title="Belum ada pemasok">Tambahkan pemasok lewat formulir di samping.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {suppliers.map((s) => {
                const open = pos.filter((p) => p.supplierId === s.id && (p.status === "ordered" || p.status === "partial")).length;
                return (
                  <li key={s.id}>
                    <details className="group">
                      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-surface-2 md:px-5 [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{s.name}</span>
                          <span className="block text-xs text-muted">{[s.contact, s.phone].filter(Boolean).join(" · ") || "Kontak belum diisi"}</span>
                        </span>
                        <span className="text-xs text-muted">Lead time <span className="font-semibold text-fg">{s.leadTimeDays} hari</span></span>
                        <span className="text-xs text-muted">{number(s.skus.length)} SKU</span>
                        <span className="text-xs text-muted">{number(open)} PO berjalan</span>
                        <span className="text-xs font-medium text-primary group-open:hidden">Ubah</span>
                        <span className="hidden text-xs font-medium text-primary group-open:inline">Tutup</span>
                      </summary>
                      <div className="border-t border-border bg-surface-2/40">
                        <SupplierForm supplier={s} products={products} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title="Tambah pemasok">
          <SupplierForm products={products} />
        </Card>
      </div>
    </>
  );
}
