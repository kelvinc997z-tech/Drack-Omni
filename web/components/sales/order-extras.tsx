import { ReceiptText, Wrench } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui";
import { countsAsSale } from "@/lib/analytics";
import { can, type Role } from "@/lib/auth/roles";
import { rupiah } from "@/lib/format";
import { isManual } from "@/lib/fulfilment/common";
import { activeInvoices, INVOICE_STATUS_LABEL, invoiceableLines, invoiceStatus, outstandingOf } from "@/lib/sales/invoices";
import { salesList } from "@/lib/sales/store";
import type { DB, Order } from "@/lib/types";

/** Subtotal rows of the order totals: item gross, discounts and DPP/PPN for orders priced by lib/sales, else the plain subtotal. */
export function OrderSubtotalRows({ o }: { o: Order }) {
  const row = "flex justify-between";
  if (!o.sales) return <div className={row}><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{rupiah(o.subtotal)}</dd></div>;
  const t = o.sales.tax;
  return (
    <>
      <div className={row}><dt className="text-muted">Subtotal barang</dt><dd className="tabular-nums">{rupiah(o.sales.itemsGross)}</dd></div>
      {o.sales.discounts.filter((d) => d.amount > 0).map((d, i) => <div key={i} className={row}><dt className="text-muted">{d.label}</dt><dd className="tabular-nums">−{rupiah(d.amount)}</dd></div>)}
      {t && (
        <>
          <div className={row}><dt className="text-muted">DPP</dt><dd className="tabular-nums">{rupiah(t.dpp)}</dd></div>
          <div className={row}><dt className="text-muted">PPN {t.rate}%{t.inclusive ? " (termasuk)" : ""}</dt><dd className="tabular-nums">{rupiah(t.ppn)}</dd></div>
        </>
      )}
      {o.sales.pointsEarned ? <div className={`${row} text-xs`}><dt className="text-muted">Poin didapat</dt><dd className="tabular-nums">+{o.sales.pointsEarned}</dd></div> : null}
    </>
  );
}

/** Customer link for roles with customer access. */
export function OrderCustomerLink({ db, o, role }: { db: DB; o: Order; role: Role }) {
  const c = o.sales?.customerId ? salesList(db, "customers").find((x) => x.id === o.sales!.customerId) : undefined;
  if (!c || !can(role, "customers.view")) return null;
  return <p><Link href={`/customers/${c.id}`} className="text-primary hover:underline">Profil pelanggan: {c.name}</Link></p>;
}

/** Invoices of a manual credit order and the next billing step; a repair link for completed orders. */
export function OrderBilling({ db, o, role }: { db: DB; o: Order; role: Role }) {
  const billing = can(role, "invoices.manage") && isManual(o) && !o.pos && countsAsSale(o);
  const repairs = can(role, "repairs.manage") && (o.status === "completed" || o.status === "shipped");
  if (!billing && !repairs) return null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const invoices = activeInvoices(db, o.id);
  const left = invoiceableLines(db, o).some((l) => l.remaining > 0);
  const needs = billing && left && (o.paymentStatus !== "paid" || invoices.length > 0);
  return (
    <Card title="Faktur & servis">
      <div className="space-y-2 p-4 text-sm md:px-5">
        {billing && invoices.map((i) => (
          <p key={i.id} className="flex justify-between gap-2">
            <Link href={`/sales/invoices/${i.id}`} className="code whitespace-nowrap text-primary hover:underline">{i.number}</Link>
            <span className="text-muted">{INVOICE_STATUS_LABEL[invoiceStatus(i, today)]} · sisa {rupiah(outstandingOf(i))}</span>
          </p>
        ))}
        {billing && !invoices.length && !needs && <p className="text-muted">Sudah lunas tanpa faktur.</p>}
        <div className="flex flex-wrap gap-2 pt-1">
          {needs && <Link href={`/sales/invoices/new?order=${o.id}`} className="btn btn-sm"><ReceiptText aria-hidden className="size-4" /> {invoices.length ? "Tagih sisa barang" : "Buat faktur"}</Link>}
          {repairs && <Link href={`/repairs/new?order=${o.id}`} className="btn-ghost btn-sm"><Wrench aria-hidden className="size-4" /> Terima servis / garansi</Link>}
        </div>
      </div>
    </Card>
  );
}

/**
 * Under an order line: the lots that left the warehouse for it (FEFO, lot-tracked SKUs) and, for a dropship
 * line, where its supplier PO stands (draft, ordered, shipped with tracking number).
 */
export function OrderLineExtras({ db, o, line, role }: { db: DB; o: Order; line: number; role: Role }) {
  const it = o.items[line];
  if (!it?.sku) return null;
  const lots = (o.lotPicks ?? []).filter((p) => p.sku === it.sku);
  let drop: { text: string; poId: string | null } | null = null;
  if (it.dropship) {
    const po = (db.purchaseOrders ?? []).find((p) => p.dropship && p.status !== "cancelled" && p.lines.some((l) => l.orderId === o.id && l.sku === it.sku));
    const supplier = (db.suppliers ?? []).find((s) => s.id === it.dropship)?.name ?? "pemasok";
    const shipped = po?.receipts.find((r) => r.dropship?.orderId === o.id);
    drop = !po
      ? { text: `Dropship dari ${supplier}: PO belum dibuat`, poId: null }
      : shipped
        ? { text: `Dropship: dikirim ${supplier}${shipped.dropship!.trackingNo ? `, resi ${shipped.dropship!.trackingNo}` : ""}`, poId: po.id }
        : po.status === "draft"
          ? { text: `Dropship dari ${supplier}: PO ${po.number} belum dipesan`, poId: po.id }
          : { text: `Dropship: dipesan ke ${supplier} (${po.number}), menunggu dikirim`, poId: po.id };
  }
  if (!lots.length && !drop) return null;
  return (
    <div className="mt-1 space-y-0.5 text-xs text-muted">
      {lots.length > 0 && <p>Lot {lots.map((p) => `${p.lotNo} × ${p.qty}${p.expiry ? ` (ED ${p.expiry})` : ""}`).join(", ")}</p>}
      {drop && (
        <p>
          {drop.poId && can(role, "inventory.adjust") ? <Link href={`/purchasing/${drop.poId}`} className="text-primary hover:underline">{drop.text}</Link> : drop.text}
        </p>
      )}
    </div>
  );
}
