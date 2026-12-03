import { Wrench } from "lucide-react";
import { createRepairAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { dateOnly } from "@/lib/format";
import { isManual } from "@/lib/fulfilment/common";
import { salesList } from "@/lib/sales/store";

export const metadata = { title: "Terima barang servis | Drack Omni" };

export default async function NewRepairPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  await requireAccess("repairs.manage");
  const sp = await searchParams;
  const db = await getDB();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const customers = [...salesList(db, "customers")].sort((a, b) => a.name.localeCompare(b.name));
  const recent = db.orders.filter((o) => o.status === "completed" || o.status === "shipped").sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 150);
  const physical = db.products.filter((p) => !p.bundle?.length);

  return (
    <>
      <PageHeader title="Terima barang servis" subtitle="Catat barang dan keluhan saat diterima. Struk servis bisa dicetak setelah disimpan." back={{ href: "/repairs", label: "Semua servis" }} />
      <ActionForm action={createRepairAction} inlineError className="card grid max-w-4xl gap-4 p-4 md:grid-cols-2 md:p-5">
        <fieldset className="space-y-3">
          <legend className="text-[15px] font-semibold">Pelanggan</legend>
          <div>
            <label htmlFor="r-cust" className="label">Pelanggan terdaftar</label>
            <select id="r-cust" name="customerId" className="input w-full" defaultValue="">
              <option value="">Bukan pelanggan terdaftar</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div><label htmlFor="r-name" className="label">atau nama</label><input id="r-name" name="customerName" className="input w-full" /></div>
          <div><label htmlFor="r-phone" className="label">No. HP</label><input id="r-phone" name="customerPhone" type="tel" className="input w-full" /></div>
          <div>
            <label htmlFor="r-order" className="label">Pesanan asal <span className="font-normal text-muted">(bila dibeli di sini)</span></label>
            <select id="r-order" name="orderId" className="input w-full" defaultValue={sp.order ?? ""}>
              <option value="">Tidak ada / tidak tahu</option>
              {recent.map((o) => <option key={o.id} value={o.id}>{o.externalOrderId} · {o.buyerName} · {dateOnly(o.createdAt)}{isManual(o) ? "" : " (marketplace)"}</option>)}
            </select>
          </div>
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="text-[15px] font-semibold">Barang</legend>
          <div>
            <label htmlFor="r-sku" className="label">Produk dari katalog</label>
            <select id="r-sku" name="productSku" className="input w-full" defaultValue="">
              <option value="">Barang di luar katalog</option>
              {physical.map((p) => <option key={p.sku} value={p.sku}>{p.sku} · {p.name}</option>)}
            </select>
          </div>
          <div><label htmlFor="r-pname" className="label">atau nama barang</label><input id="r-pname" name="productName" className="input w-full" /></div>
          <div><label htmlFor="r-serial" className="label">No. seri</label><input id="r-serial" name="serial" className="input w-full" /></div>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="warranty" value="1" className="size-4 accent-primary" /> Klaim garansi (suku cadang tidak ditagih)</label>
        </fieldset>
        <div className="md:col-span-2"><label htmlFor="r-complaint" className="label">Keluhan</label><textarea id="r-complaint" name="complaint" rows={3} required className="input w-full py-2" /></div>
        <div className="grid grid-cols-3 gap-3 md:col-span-2">
          <div><label htmlFor="r-date" className="label">Tanggal terima</label><input id="r-date" name="receivedDate" type="date" defaultValue={today} className="input w-full" /></div>
          <div>
            <label htmlFor="r-wh" className="label">Gudang suku cadang</label>
            <select id="r-wh" name="warehouseId" defaultValue={db.settings.defaultWarehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          </div>
          <div><label htmlFor="r-fee" className="label">Biaya jasa (Rp)</label><input id="r-fee" name="serviceFee" inputMode="numeric" defaultValue={0} className="input w-full" /></div>
        </div>
        <SubmitButton className="btn-primary md:col-span-2 md:justify-self-end" icon={<Wrench aria-hidden className="size-4" />}>Simpan tiket servis</SubmitButton>
      </ActionForm>
    </>
  );
}
