import { notFound } from "next/navigation";
import { PrintButton } from "@/components/fulfilment/print-button";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { dateOnly, number, rupiah } from "@/lib/format";
import { orderedValueOf, termsOf } from "@/lib/inventory/payables";
import { list } from "@/lib/inventory/store";
import { baseUnitOf, describeLineQty, lineInUnit, lineValue, packCostOf } from "@/lib/inventory/uom";
import { formatNpwp, termsLabel } from "@/lib/inventory/supplier-profile";

/**
 * Printable purchase order, one A4 sheet, black on white in every theme (same pattern as the invoices in
 * orders/print). "Unduh PDF" is the browser's print dialog with "Save as PDF".
 */
export default async function PoPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenantId } = await requireAccess("inventory.adjust");
  const db = await getDB();
  const po = list(db, "purchaseOrders").find((p) => p.id === id);
  if (!po) notFound();
  const s = list(db, "suppliers").find((x) => x.id === po.supplierId);
  const wh = db.warehouses.find((w) => w.id === po.warehouseId);
  const business = businessNameOf(tenantId) || db.settings.businessName || "";
  const product = (sku: string) => db.products.find((p) => p.sku === sku);
  const qty = po.lines.reduce((a, l) => a + l.qty, 0);

  return (
    <div className="mx-auto max-w-4xl">
      <style>{"@media print { @page { size: A4; margin: 14mm; } }"}</style>
      <div className="no-print">
        <PageHeader
          title="Cetak purchase order"
          subtitle="Untuk PDF, pilih Simpan sebagai PDF di dialog cetak."
          back={{ href: `/purchasing/${po.id}`, label: `Kembali ke ${po.number}` }}
          actions={<PrintButton label="Cetak / Unduh PDF" />}
        />
      </div>
      <article className="mx-auto max-w-3xl rounded-md border border-border bg-white p-6 text-sm text-black shadow-sm md:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/30 pb-4">
          <div className="min-w-0">
            <p className="text-xl font-semibold">{business || "-"}</p>
            {wh && <p className="text-black/70">Kirim ke: {wh.name}, {wh.city}</p>}
          </div>
          <div className="text-right">
            <p className="text-2xl font-light tracking-tight">PURCHASE ORDER</p>
            <p className="font-mono text-sm">{po.number}</p>
            {po.status === "draft" && <p className="mt-1 text-xs font-semibold uppercase">Draft, belum dipesan</p>}
            {po.status === "cancelled" && <p className="mt-1 text-xs font-semibold uppercase">Dibatalkan</p>}
          </div>
        </header>

        <section className="grid gap-4 py-4 sm:grid-cols-3 print:grid-cols-3">
          <div className="min-w-0 sm:col-span-2 print:col-span-2">
            <p className="text-xs text-black/70">Kepada</p>
            <p className="font-semibold">{s?.name ?? "Pemasok dihapus"}</p>
            {s?.contact && <p>u.p. {s.contact}</p>}
            {(s?.address || s?.city) && <p>{[s.address, s.city].filter(Boolean).join(", ")}</p>}
            {(s?.phone || s?.email) && <p>{[s.phone, s.email].filter(Boolean).join(" · ")}</p>}
            {s?.npwp && <p className="text-xs">NPWP {formatNpwp(s.npwp)}</p>}
          </div>
          <div>
            <p className="text-xs text-black/70">Tanggal PO</p>
            <p>{dateOnly(po.orderedAt ?? po.createdAt)}</p>
            <p className="mt-1 text-xs text-black/70">Perkiraan tiba</p>
            <p>{po.expectedAt ? dateOnly(po.expectedAt) : s ? `${s.leadTimeDays} hari setelah PO` : "-"}</p>
            <p className="mt-1 text-xs text-black/70">Pembayaran</p>
            <p>{termsLabel(termsOf(po, s))}</p>
          </div>
        </section>

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-y border-black text-left text-xs text-black/70">
              <th className="py-2 pr-2 font-medium">No.</th>
              <th className="py-2 font-medium">Produk</th>
              <th className="py-2 text-right font-medium">Qty</th>
              <th className="py-2 text-right font-medium">Harga</th>
              <th className="py-2 text-right font-medium">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {po.lines.map((l, i) => (
              <tr key={l.sku} className="break-inside-avoid border-b border-black/15">
                <td className="py-2 pr-2 align-top tabular-nums">{i + 1}</td>
                <td className="py-2 pr-3">{product(l.sku)?.name ?? l.sku}<span className="block font-mono text-xs text-black/70">{l.sku}</span></td>
                {/* Bought per purchase unit: both units, the price per pack as agreed. */}
                <td className="py-2 text-right tabular-nums">{lineInUnit(l) ? <>{describeLineQty(db, l).split(" (")[0]}<span className="block text-xs text-black/70">{number(l.qty)} {baseUnitOf(product(l.sku))}</span></> : number(l.qty)}</td>
                <td className="py-2 text-right whitespace-nowrap tabular-nums">{lineInUnit(l) ? <>{rupiah(packCostOf(l))}/{l.uom}<span className="block text-xs text-black/70">{rupiah(Math.round(l.unitCost))}/{baseUnitOf(product(l.sku))}</span></> : rupiah(l.unitCost)}</td>
                <td className="py-2 text-right whitespace-nowrap tabular-nums">{rupiah(lineValue(l.qty, l.unitCost))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-black font-semibold">
              <td colSpan={2} className="py-2">Total</td>
              <td className="py-2 text-right tabular-nums">{number(qty)}</td>
              <td />
              <td className="py-2 text-right whitespace-nowrap tabular-nums">{rupiah(orderedValueOf(po))}</td>
            </tr>
          </tfoot>
        </table>

        {po.note && (
          <div className="mt-4">
            <p className="text-xs text-black/70">Catatan</p>
            <p>{po.note}</p>
          </div>
        )}
        <p className="mt-4 text-xs text-black/70">Mohon cantumkan nomor PO pada surat jalan dan faktur.</p>
        <div className="mt-12 grid grid-cols-2 gap-8 text-center text-xs print:mt-16">
          <div><div className="h-16" /><div className="border-t border-black pt-1">{business || "Pemesan"}</div></div>
          <div><div className="h-16" /><div className="border-t border-black pt-1">{s?.name ?? "Pemasok"}</div></div>
        </div>
      </article>
    </div>
  );
}
