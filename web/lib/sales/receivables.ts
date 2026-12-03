// Piutang (pure): open invoices with aging, plus sales not yet invoiced (quote and repair orders on credit).
import { countsAsSale } from "../analytics";
import { toCsv } from "../finance/csv";
import { isManual } from "../fulfilment/common";
import type { DB } from "../types";
import { activeInvoices, daysBetween, outstandingOf, paidOf } from "./invoices";
import { salesList } from "./store";

export type AgingBucket = "current" | "d1_30" | "d31_60" | "d61_90" | "d90";
export const AGING_LABEL: Record<AgingBucket, string> = { current: "Belum jatuh tempo", d1_30: "Lewat 1–30 hari", d31_60: "Lewat 31–60 hari", d61_90: "Lewat 61–90 hari", d90: "Lewat >90 hari" };
export const AGING_KEYS = Object.keys(AGING_LABEL) as AgingBucket[];

export function bucketOf(daysOverdue: number): AgingBucket {
  if (daysOverdue <= 0) return "current";
  if (daysOverdue <= 30) return "d1_30";
  if (daysOverdue <= 60) return "d31_60";
  if (daysOverdue <= 90) return "d61_90";
  return "d90";
}

export type ReceivableRow = { invoiceId: string; number: string; customerId: string | null; customer: string; orderId: string; issueDate: string; dueDate: string; total: number; paid: number; outstanding: number; daysOverdue: number; bucket: AgingBucket };

export function receivableRows(db: DB, today: string): ReceivableRow[] {
  return salesList(db, "invoices")
    .filter((i) => outstandingOf(i) > 0)
    .map((i) => {
      const daysOverdue = Math.max(0, daysBetween(i.dueDate, today));
      return { invoiceId: i.id, number: i.number, customerId: i.customerId, customer: i.customerName, orderId: i.orderId, issueDate: i.issueDate, dueDate: i.dueDate, total: i.total, paid: paidOf(i), outstanding: outstandingOf(i), daysOverdue, bucket: bucketOf(daysOverdue) };
    })
    .sort((a, b) => b.daysOverdue - a.daysOverdue || a.dueDate.localeCompare(b.dueDate));
}

/** Credit sales (counted as revenue, still unpaid) whose total is not fully invoiced yet. */
export function uninvoiced(db: DB) {
  return db.orders
    .filter((o) => isManual(o) && !o.pos && o.paymentStatus === "unpaid" && countsAsSale(o))
    .map((o) => ({ order: o, amount: o.total - activeInvoices(db, o.id).reduce((a, i) => a + i.total, 0) }))
    .filter((x) => x.amount > 0);
}

export function agingSummary(rows: ReceivableRow[]) {
  const by = Object.fromEntries(AGING_KEYS.map((k) => [k, { count: 0, amount: 0 }])) as Record<AgingBucket, { count: number; amount: number }>;
  for (const r of rows) {
    by[r.bucket].count++;
    by[r.bucket].amount += r.outstanding;
  }
  const overdue = rows.filter((r) => r.daysOverdue > 0);
  return { by, total: rows.reduce((a, r) => a + r.outstanding, 0), overdueCount: overdue.length, overdueAmount: overdue.reduce((a, r) => a + r.outstanding, 0) };
}

/** Open invoice balance of one customer. */
export const customerReceivable = (db: DB, customerId: string) => salesList(db, "invoices").filter((i) => i.customerId === customerId).reduce((a, i) => a + Math.max(0, outstandingOf(i)), 0);

export function receivablesCsv(rows: ReceivableRow[]) {
  return toCsv([
    ["nomor_faktur", "pelanggan", "tanggal", "jatuh_tempo", "total", "dibayar", "sisa", "hari_lewat_tempo", "umur"],
    ...rows.map((r) => [r.number, r.customer, r.issueDate, r.dueDate, r.total, r.paid, r.outstanding, r.daysOverdue, AGING_LABEL[r.bucket]]),
  ]);
}
