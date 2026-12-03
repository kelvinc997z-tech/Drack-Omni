import { toCsv } from "../finance/csv";
import { dayKey, rupiah } from "../format";
import type { DB, PurchaseOrder, Supplier, SupplierPayment, SupplierPaymentMethod } from "../types";
import { receivedValueOf } from "./supplier-prices";
import { lineValue } from "./uom";

// Supplier payables (hutang pemasok), pure.
//
// Basis (Settings.payableBasis, default "received"): a PO owes the value of the goods received so far
// (receipt qty × unit cost), which matches the supplier's invoice per delivery and is what most sellers
// book. With "ordered", an ordered/partial PO owes its full ordered value from the order date. A PO closed
// short (partial → received) owes only what arrived; a cancelled PO owes nothing.
//
//   paid        = payments − refunds received back
//   outstanding = max(0, payable − paid)                       (what is due now)
//   cap         = most the PO can ever cost: ordered value while open, received value once closed, 0 if cancelled
//   refundDue   = max(0, paid − cap)                            (cancelled or overpaid PO: supplier owes money back)
//   status      = refund if refundDue > 0, unpaid if paid = 0, paid if paid ≥ cap, else partial
//   due date    = first receipt day (received basis) or order day (ordered basis) + payment terms in days
//   overdue     = outstanding > 0 and today (Asia/Jakarta) is after the due date
//
// Payments are cash out, not costs: the P&L already charges HPP when goods are sold, so supplier payments
// never enter the P&L (that would count the same goods twice). They show as cash flow instead.

export type PayableBasis = "received" | "ordered";
export type PayStatus = "unpaid" | "partial" | "paid" | "refund";

export const PAY_STATUS_LABEL: Record<PayStatus, string> = { unpaid: "Belum dibayar", partial: "Sebagian", paid: "Lunas", refund: "Perlu refund" };
export const PAY_METHOD_LABEL: Record<SupplierPaymentMethod, string> = { transfer: "Transfer", cash: "Tunai", other: "Lainnya" };
export const PAY_METHODS = Object.keys(PAY_METHOD_LABEL) as SupplierPaymentMethod[];

export const basisOf = (db: DB): PayableBasis => (db.settings.payableBasis === "ordered" ? "ordered" : "received");
export const paymentsOf = (po: PurchaseOrder): SupplierPayment[] => po.payments ?? [];
export const orderedValueOf = (po: PurchaseOrder) => po.lines.reduce((a, l) => a + lineValue(l.qty, l.unitCost), 0);

/** POs that can carry a payable: placed and not a draft. Cancelled ones only matter while money is still with the supplier. */
export const HAS_PAYABLE = new Set<PurchaseOrder["status"]>(["ordered", "partial", "received"]);

export function addDays(key: string, days: number) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromKey: string, toKey: string) {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86400000);
}

export function termsOf(po: PurchaseOrder, supplier: Supplier | undefined) {
  return po.termsDays ?? supplier?.paymentTermsDays ?? 0;
}

export type PoPayable = {
  po: PurchaseOrder;
  basis: PayableBasis;
  supplier: Supplier | undefined;
  ordered: number;
  received: number;
  payable: number;
  paid: number;
  outstanding: number;
  cap: number;
  refundDue: number;
  status: PayStatus;
  termsDays: number;
  /** YYYY-MM-DD, null while nothing is owed yet (received basis, nothing received). */
  dueDate: string | null;
  overdue: boolean;
  /** Days past due (positive) or until due (negative); null without a due date. */
  daysLate: number | null;
};

export function poPayable(db: DB, po: PurchaseOrder, now = new Date()): PoPayable {
  const supplier = (db.suppliers ?? []).find((s) => s.id === po.supplierId);
  const basis = basisOf(db);
  const ordered = orderedValueOf(po);
  const received = receivedValueOf(po);
  const open = po.status === "ordered" || po.status === "partial";
  const payable = po.status === "cancelled" || po.status === "draft" ? 0 : basis === "ordered" && open ? ordered : received;
  const cap = po.status === "cancelled" ? 0 : po.status === "received" ? received : ordered;
  const paid = paymentsOf(po).reduce((a, p) => a + (p.kind === "refund" ? -p.amount : p.amount), 0);
  const outstanding = Math.max(0, payable - paid);
  const refundDue = Math.max(0, paid - cap);
  const status: PayStatus = refundDue > 0 ? "refund" : paid <= 0 ? "unpaid" : paid >= cap ? "paid" : "partial";
  const termsDays = termsOf(po, supplier);
  const firstReceipt = po.receipts.reduce<string | null>((m, r) => (!m || r.at < m ? r.at : m), null);
  const base = basis === "ordered" && open ? po.orderedAt : (firstReceipt ?? (basis === "ordered" ? po.orderedAt : null));
  const dueDate = base && payable > 0 ? addDays(dayKey(base), termsDays) : null;
  const today = dayKey(now);
  const daysLate = dueDate ? daysBetween(dueDate, today) : null;
  return { po, basis, supplier, ordered, received, payable, paid, outstanding, cap, refundDue, status, termsDays, dueDate, overdue: outstanding > 0 && daysLate !== null && daysLate > 0, daysLate };
}

/** Payables of every PO that owes money, holds a DP, or has money to come back. */
export function payableRows(db: DB, now = new Date()) {
  return (db.purchaseOrders ?? [])
    .filter((po) => HAS_PAYABLE.has(po.status) || (po.status === "cancelled" && paymentsOf(po).length))
    .map((po) => poPayable(db, po, now));
}

export function payablesSummary(db: DB, now = new Date()) {
  const rows = payableRows(db, now);
  const today = dayKey(now);
  const in7 = addDays(today, 7);
  const owing = rows.filter((r) => r.outstanding > 0);
  const bySupplier = new Map<string, { supplierId: string; name: string; outstanding: number; overdue: number; prepaid: number; refundDue: number; count: number; nextDue: string | null }>();
  for (const r of rows) {
    const k = r.po.supplierId;
    const cur = bySupplier.get(k) ?? { supplierId: k, name: r.supplier?.name ?? "Pemasok dihapus", outstanding: 0, overdue: 0, prepaid: 0, refundDue: 0, count: 0, nextDue: null };
    cur.outstanding += r.outstanding;
    if (r.overdue) cur.overdue += r.outstanding;
    if (r.status !== "refund" && r.paid > r.payable) cur.prepaid += r.paid - r.payable;
    cur.refundDue += r.refundDue;
    if (r.outstanding > 0) {
      cur.count++;
      if (r.dueDate && (!cur.nextDue || r.dueDate < cur.nextDue)) cur.nextDue = r.dueDate;
    }
    bySupplier.set(k, cur);
  }
  return {
    rows,
    owing: owing.sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.po.number.localeCompare(b.po.number)),
    outstanding: owing.reduce((a, r) => a + r.outstanding, 0),
    overdue: owing.filter((r) => r.overdue).reduce((a, r) => a + r.outstanding, 0),
    overdueCount: owing.filter((r) => r.overdue).length,
    dueSoon: owing.filter((r) => !r.overdue && r.dueDate && r.dueDate <= in7).reduce((a, r) => a + r.outstanding, 0),
    refundDue: rows.reduce((a, r) => a + r.refundDue, 0),
    bySupplier: [...bySupplier.values()].filter((s) => s.outstanding || s.prepaid || s.refundDue).sort((a, b) => b.overdue - a.overdue || b.outstanding - a.outstanding),
  };
}

/** Outstanding payable of one supplier. */
export function supplierPayable(db: DB, supplierId: string, now = new Date()) {
  const rows = payableRows(db, now).filter((r) => r.po.supplierId === supplierId);
  return { outstanding: rows.reduce((a, r) => a + r.outstanding, 0), overdue: rows.filter((r) => r.overdue).reduce((a, r) => a + r.outstanding, 0), refundDue: rows.reduce((a, r) => a + r.refundDue, 0) };
}

export type PaymentInput = { date: string; amount: number; method: string; reference: string; note: string; kind?: "refund" };

/**
 * Validate a payment against a PO. Payments need a placed PO; the total paid may not exceed the PO's cap
 * (ordered value while open, received value once closed) unless `confirmOverpay` is set. A refund needs
 * money due back and may not exceed it.
 */
export function validatePayment(db: DB, po: PurchaseOrder, input: PaymentInput, confirmOverpay = false, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(`${input.date}T00:00:00Z`))) throw new Error("Tanggal tidak valid");
  if (input.date > dayKey(now)) throw new Error("Tanggal pembayaran tidak boleh di masa depan");
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("Nominal harus lebih dari 0");
  if (!(PAY_METHODS as string[]).includes(input.method)) throw new Error("Metode pembayaran tidak valid");
  if (input.reference.length > 80) throw new Error("Referensi maksimal 80 karakter");
  if (input.note.length > 200) throw new Error("Catatan maksimal 200 karakter");
  const p = poPayable(db, po, now);
  if (input.kind === "refund") {
    if (p.refundDue <= 0) throw new Error("Tidak ada dana yang perlu dikembalikan pemasok untuk PO ini");
    if (input.amount > p.refundDue) throw new Error(`Refund melebihi dana yang perlu kembali (${rupiah(p.refundDue)})`);
  } else {
    if (po.status === "draft") throw new Error("Pesan PO ke pemasok dulu sebelum mencatat pembayaran");
    if (po.status === "cancelled") throw new Error("PO ini dibatalkan. Catat refund bila pemasok mengembalikan dana.");
    if (p.paid + input.amount > p.cap && !confirmOverpay) {
      throw new Error(`Pembayaran melebihi total PO (sisa maksimal ${rupiah(Math.max(0, p.cap - p.paid))}). Centang konfirmasi lebih bayar bila memang disengaja.`);
    }
  }
  return { date: input.date, amount: input.amount, method: input.method as SupplierPaymentMethod, reference: input.reference.trim(), note: input.note.trim(), ...(input.kind === "refund" ? { kind: "refund" as const } : {}) };
}

/** Cash paid to suppliers (payments − refunds) with a date in [fromKey, toKey]. */
export function supplierCashOut(db: DB, fromKey: string, toKey: string) {
  let paid = 0, refunded = 0, count = 0;
  for (const po of db.purchaseOrders ?? []) {
    for (const p of paymentsOf(po)) {
      if (p.date < fromKey || p.date > toKey) continue;
      count++;
      if (p.kind === "refund") refunded += p.amount;
      else paid += p.amount;
    }
  }
  return { paid, refunded, net: paid - refunded, count };
}

export function payablesCsv(rows: PoPayable[]) {
  return toCsv([
    ["no_po", "pemasok", "status_po", "tanggal_pesan", "nilai_dipesan", "nilai_diterima", "hutang", "dibayar", "sisa", "status_bayar", "termin_hari", "jatuh_tempo", "lewat_hari", "dikembalikan_pemasok"],
    ...rows.map((r) => [
      r.po.number,
      r.supplier?.name ?? "Pemasok dihapus",
      r.po.status,
      r.po.orderedAt ? dayKey(r.po.orderedAt) : "",
      r.ordered,
      r.received,
      r.payable,
      r.paid,
      r.outstanding,
      PAY_STATUS_LABEL[r.status],
      r.termsDays,
      r.dueDate ?? "",
      r.overdue ? r.daysLate : 0,
      r.refundDue,
    ]),
  ]);
}
