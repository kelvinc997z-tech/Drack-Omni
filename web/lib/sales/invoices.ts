// Customer invoices (pure): full or partial invoices from an order, payments, status.
// Invoices are billing documents: they never add revenue. Revenue stays on the order (see buildPnl), so a
// partial invoice, a DP or an installment cannot double-count a sale.
import { toCsv } from "../finance/csv";
import type { DB, Order } from "../types";
import { orderDiscountTotal } from "./checkout";
import { termsOfCustomer } from "./customers";
import { salesList } from "./store";
import { computeTax } from "./tax";
import type { Invoice, InvoiceLine, InvoicePayment } from "./types";

export const addDays = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export const daysBetween = (fromYmd: string, toYmd: string) => Math.round((Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${fromYmd}T00:00:00Z`)) / 86400000);

export const activeInvoices = (db: DB, orderId: string) => salesList(db, "invoices").filter((i) => i.orderId === orderId && !i.voidedAt);

/** Quantity already invoiced per order line (void invoices excluded). */
export function invoicedQty(db: DB, orderId: string) {
  const m = new Map<number, number>();
  for (const inv of activeInvoices(db, orderId)) for (const l of inv.lines) m.set(l.orderLine, (m.get(l.orderLine) ?? 0) + l.qty);
  return m;
}

/** Lines of an order with the quantity still to invoice. */
export function invoiceableLines(db: DB, o: Order) {
  const done = invoicedQty(db, o.id);
  return o.items.map((it, i) => ({ line: i, sku: it.sku, name: it.name, price: it.price, qty: it.qty, invoiced: done.get(i) ?? 0, remaining: it.qty - (done.get(i) ?? 0) }));
}

export const paidOf = (inv: Pick<Invoice, "payments">) => inv.payments.reduce((a, p) => a + p.amount, 0);
export const outstandingOf = (inv: Invoice) => (inv.voidedAt ? 0 : inv.total - paidOf(inv));

export type InvoiceStatus = "void" | "paid" | "partial" | "overdue" | "unpaid";
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = { void: "Dibatalkan", paid: "Lunas", partial: "Dibayar sebagian", overdue: "Jatuh tempo", unpaid: "Belum dibayar" };
export const INVOICE_STATUS_TONE: Record<InvoiceStatus, string> = {
  void: "bg-surface-3 text-neutral-strong",
  paid: "bg-success-soft text-success",
  partial: "bg-info-soft text-info",
  overdue: "bg-danger-soft text-danger",
  unpaid: "bg-warning-soft text-warning",
};

export function invoiceStatus(inv: Invoice, today: string): InvoiceStatus {
  if (inv.voidedAt) return "void";
  const out = outstandingOf(inv);
  if (out <= 0) return "paid";
  if (today > inv.dueDate) return "overdue";
  return paidOf(inv) > 0 ? "partial" : "unpaid";
}

/**
 * Amounts of a new invoice for the picked lines. Discount and PPN are spread by line value; the invoice
 * that completes the order takes the remainder of discount, DPP, PPN and the shipping fee, so the invoices
 * of a fully invoiced order always add up to the order total exactly.
 */
export function draftInvoice(db: DB, o: Order, picks: { line: number; qty: number }[], opts: { includeShipping: boolean; issueDate: string }) {
  const lines = invoiceableLines(db, o);
  const chosen: InvoiceLine[] = [];
  for (const p of picks) {
    if (!p.qty) continue;
    const l = lines[p.line];
    if (!l) throw new Error("Baris pesanan tidak ditemukan");
    if (!Number.isSafeInteger(p.qty) || p.qty < 0) throw new Error(`Jumlah ${l.name} tidak valid`);
    if (p.qty > l.remaining) throw new Error(`${l.name}: sisa yang belum ditagih ${l.remaining}`);
    chosen.push({ orderLine: p.line, sku: l.sku ?? "", name: l.name, qty: p.qty, price: l.price });
  }
  if (!chosen.length) throw new Error("Pilih minimal satu barang untuk ditagih");
  const prev = activeInvoices(db, o.id);
  const sumPrev = (k: "discount" | "dpp" | "ppn" | "shippingFee") => prev.reduce((a, i) => a + i[k], 0);
  const remainingAfter = lines.reduce((a, l) => a + l.remaining, 0) - chosen.reduce((a, l) => a + l.qty, 0);
  const final = remainingAfter === 0;
  const orderGross = o.items.reduce((a, it) => a + it.price * it.qty, 0);
  const orderDiscount = orderDiscountTotal(o);
  const gross = chosen.reduce((a, l) => a + l.price * l.qty, 0);
  const discount = final ? orderDiscount - sumPrev("discount") : orderGross ? Math.round((orderDiscount * gross) / orderGross) : 0;
  const shippingLeft = o.shippingFee - sumPrev("shippingFee");
  const shippingFee = final || opts.includeShipping ? shippingLeft : 0;
  const t = o.sales?.tax;
  let dpp: number, ppn: number;
  if (t && final) {
    dpp = t.dpp - sumPrev("dpp");
    ppn = t.ppn - sumPrev("ppn");
  } else if (t) {
    const x = computeTax(gross - discount, t);
    dpp = x.dpp;
    ppn = x.ppn;
  } else {
    dpp = gross - discount;
    ppn = 0;
  }
  const customerId = o.sales?.customerId ?? null;
  return { lines: chosen, gross, discount, shippingFee, dpp, ppn, total: dpp + ppn + shippingFee, final, customerId, dueDate: addDays(opts.issueDate, termsOfCustomer(db, customerId)) };
}

export const PAYMENT_KIND_LABEL: Record<InvoicePayment["kind"], string> = { dp: "DP", installment: "Cicilan", full: "Pelunasan" };
export const PAY_METHOD_LABEL: Record<InvoicePayment["method"], string> = { transfer: "Transfer", cash: "Tunai", qris: "QRIS", other: "Lainnya" };

export function validatePayment(inv: Invoice, p: { amount: number; date: string; method: string; kind: string }) {
  if (inv.voidedAt) throw new Error("Faktur ini sudah dibatalkan");
  const out = outstandingOf(inv);
  if (out <= 0) throw new Error("Faktur ini sudah lunas");
  if (!Number.isSafeInteger(p.amount) || p.amount <= 0) throw new Error("Jumlah bayar tidak valid");
  if (p.amount > out) throw new Error(`Jumlah melebihi sisa tagihan (${out.toLocaleString("id-ID")})`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) throw new Error("Tanggal bayar tidak valid");
  if (!(p.method in PAY_METHOD_LABEL)) throw new Error("Metode bayar tidak valid");
  if (!(p.kind in PAYMENT_KIND_LABEL)) throw new Error("Jenis pembayaran tidak valid");
  return { amount: p.amount, date: p.date, method: p.method as InvoicePayment["method"], kind: p.kind as InvoicePayment["kind"] };
}

/** An order is paid once its invoices cover the whole order total and each of them is paid. */
export function orderFullyPaid(db: DB, o: Order) {
  const inv = activeInvoices(db, o.id);
  const billed = inv.reduce((a, i) => a + i.total, 0);
  return inv.length > 0 && billed >= o.total && inv.every((i) => outstandingOf(i) <= 0);
}

export function invoicesCsv(rows: Invoice[], today: string) {
  return toCsv([
    ["nomor", "tanggal", "jatuh_tempo", "pelanggan", "dpp", "ppn", "ongkir", "total", "dibayar", "sisa", "status"],
    ...rows.map((i) => [i.number, i.issueDate, i.dueDate, i.customerName, i.dpp, i.ppn, i.shippingFee, i.total, paidOf(i), outstandingOf(i), INVOICE_STATUS_LABEL[invoiceStatus(i, today)]]),
  ]);
}
