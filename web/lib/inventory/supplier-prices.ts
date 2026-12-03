import { dayKey } from "../format";
import type { DB, PurchaseOrder, Supplier } from "../types";
import { lineValue } from "./uom";

// Supplier prices and supplier performance (pure, read-only: never mutates the DB).
//
// Unit cost auto-fill for a PO line, in this order:
//   1. the supplier's price list (Supplier.prices)
//   2. the last price received from that supplier (Supplier.lastPrices, else the latest receipt in its POs)
//   3. the product's current HPP
// Price comparison per SKU uses the same price per supplier (price list, else last price).

export type PriceSource = "pricelist" | "last" | "hpp";
export const PRICE_SOURCE_LABEL: Record<PriceSource, string> = { pricelist: "daftar harga", last: "harga terakhir", hpp: "HPP" };

const suppliers = (db: DB) => db.suppliers ?? [];
const pos = (db: DB) => db.purchaseOrders ?? [];

export function listPriceOf(s: Supplier | undefined, sku: string) {
  return s?.prices?.find((p) => p.sku === sku) ?? null;
}

/** Last unit cost received from a supplier for a SKU (stored on receive; older data falls back to receipts). */
export function lastPriceOf(db: DB, supplierId: string, sku: string): { unitCost: number; at: string } | null {
  const s = suppliers(db).find((x) => x.id === supplierId);
  const stored = s?.lastPrices?.find((p) => p.sku === sku);
  if (stored) return { unitCost: stored.unitCost, at: stored.at };
  let best: { unitCost: number; at: string } | null = null;
  for (const po of pos(db)) {
    if (po.supplierId !== supplierId) continue;
    for (const r of po.receipts) for (const l of r.lines) if (l.sku === sku && (!best || r.at > best.at)) best = { unitCost: l.unitCost, at: r.at };
  }
  return best;
}

/** Last price per SKU for one supplier, newest first. */
export function lastPricesOf(db: DB, supplierId: string) {
  const skus = new Set<string>();
  const s = suppliers(db).find((x) => x.id === supplierId);
  for (const p of s?.lastPrices ?? []) skus.add(p.sku);
  for (const po of pos(db)) if (po.supplierId === supplierId) for (const r of po.receipts) for (const l of r.lines) skus.add(l.sku);
  return [...skus].map((sku) => ({ sku, ...lastPriceOf(db, supplierId, sku)! })).sort((a, b) => b.at.localeCompare(a.at));
}

/** The unit cost a new PO line gets, and where it came from. */
export function suggestedCost(db: DB, supplierId: string, sku: string): { unitCost: number; source: PriceSource } {
  const listed = listPriceOf(suppliers(db).find((x) => x.id === supplierId), sku);
  if (listed) return { unitCost: listed.unitCost, source: "pricelist" };
  const last = lastPriceOf(db, supplierId, sku);
  if (last) return { unitCost: last.unitCost, source: "last" };
  return { unitCost: db.products.find((p) => p.sku === sku)?.cost ?? 0, source: "hpp" };
}

/** Preferred supplier of a SKU: the first supplier that lists it as a supplied SKU. */
export function preferredSupplierOf(db: DB, sku: string): Supplier | null {
  return suppliers(db).find((s) => s.skus.includes(sku)) ?? null;
}

export type Offer = { supplierId: string; name: string; unitCost: number; source: Exclude<PriceSource, "hpp">; minQty?: number; updatedAt: string; preferred: boolean; cheapest: boolean };

/** Every supplier's price for a SKU, cheapest first; the cheapest offer(s) flagged. */
export function priceComparison(db: DB, sku: string): Offer[] {
  const preferred = preferredSupplierOf(db, sku)?.id;
  const offers: Offer[] = [];
  for (const s of suppliers(db)) {
    const listed = listPriceOf(s, sku);
    const last = listed ? null : lastPriceOf(db, s.id, sku);
    if (!listed && !last) continue;
    offers.push({
      supplierId: s.id,
      name: s.name,
      unitCost: listed ? listed.unitCost : last!.unitCost,
      source: listed ? "pricelist" : "last",
      minQty: listed?.minQty,
      updatedAt: listed ? listed.updatedAt : last!.at,
      preferred: s.id === preferred,
      cheapest: false,
    });
  }
  offers.sort((a, b) => a.unitCost - b.unitCost || Number(b.preferred) - Number(a.preferred) || a.name.localeCompare(b.name));
  const min = offers[0]?.unitCost;
  for (const o of offers) o.cheapest = o.unitCost === min;
  return offers;
}

/** The cheapest offer from a supplier other than `supplierId`, when it is strictly cheaper than `unitCost`. */
export function cheaperAlternative(db: DB, sku: string, supplierId: string | null, unitCost: number) {
  const alt = priceComparison(db, sku).find((o) => o.supplierId !== supplierId);
  return alt && alt.unitCost < unitCost ? alt : null;
}

// ---- Supplier performance ---------------------------------------------------------

const DAY = 86400000;
/** Value of the goods received so far (receipt qty × unit cost). */
export const receivedValueOf = (po: PurchaseOrder) => po.receipts.reduce((a, r) => a + r.lines.reduce((s, l) => s + lineValue(l.qty, l.unitCost), 0), 0);

export type SupplierStats = {
  poCount: number;
  openCount: number;
  spendYear: number;
  spendAll: number;
  /** Completed POs whose last receipt came on or before the expected date (Jakarta day), 0–1; null = none completed. */
  onTimeRate: number | null;
  onTimeBase: number;
  /** Average days from ordering to the first receipt; null = nothing received yet. */
  avgLeadDays: number | null;
};

export function supplierStats(db: DB, supplierId: string, now = new Date()): SupplierStats {
  const year = dayKey(now).slice(0, 4);
  const mine = pos(db).filter((p) => p.supplierId === supplierId && p.status !== "draft");
  let spendYear = 0, spendAll = 0, onTime = 0, completed = 0, leadSum = 0, leadN = 0;
  for (const po of mine) {
    for (const r of po.receipts) {
      const v = r.lines.reduce((s, l) => s + lineValue(l.qty, l.unitCost), 0);
      spendAll += v;
      if (dayKey(r.at).startsWith(year)) spendYear += v;
    }
    if (!po.receipts.length) continue;
    const first = po.receipts.reduce((m, r) => (r.at < m ? r.at : m), po.receipts[0].at);
    const last = po.receipts.reduce((m, r) => (r.at > m ? r.at : m), po.receipts[0].at);
    if (po.orderedAt) {
      leadSum += Math.max(0, (Date.parse(first) - Date.parse(po.orderedAt)) / DAY);
      leadN++;
    }
    if (po.status === "received" && po.expectedAt) {
      completed++;
      if (dayKey(last) <= dayKey(po.expectedAt)) onTime++;
    }
  }
  return {
    poCount: mine.length,
    openCount: mine.filter((p) => p.status === "ordered" || p.status === "partial").length,
    spendYear,
    spendAll,
    onTimeRate: completed ? onTime / completed : null,
    onTimeBase: completed,
    avgLeadDays: leadN ? Math.round((leadSum / leadN) * 10) / 10 : null,
  };
}
