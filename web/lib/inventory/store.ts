import { dayKey } from "../format";
import type { BinLocation, DB, PurchaseOrder, Stocktake, Supplier, VariantGroup } from "../types";

// Inventory & purchasing collections are optional in DB so db.json files written
// before they existed keep loading. Always read them through these helpers.

export const variantGroupsOf = (db: DB): VariantGroup[] => (db.variantGroups ??= []);
export const suppliersOf = (db: DB): Supplier[] => (db.suppliers ??= []);
export const purchaseOrdersOf = (db: DB): PurchaseOrder[] => (db.purchaseOrders ??= []);
export const stocktakesOf = (db: DB): Stocktake[] => (db.stocktakes ??= []);
export const binsOf = (db: DB): BinLocation[] => (db.bins ??= []);

/** Read-only variant for render code: never mutates the snapshot. */
export function list<K extends "variantGroups" | "suppliers" | "purchaseOrders" | "stocktakes" | "bins">(db: DB, key: K): NonNullable<DB[K]> {
  return (db[key] ?? []) as NonNullable<DB[K]>;
}

/** Next human-facing document number, e.g. PO-2611-0007 (prefix-yymm-seq). */
export function nextNumber(existing: string[], prefix: string, now = new Date()) {
  // Month in Asia/Jakarta, like every other date in the app (the server may run in UTC).
  const ym = dayKey(now).slice(2, 7).replace("-", "");
  const head = `${prefix}-${ym}-`;
  const max = existing.filter((n) => n.startsWith(head)).reduce((m, n) => Math.max(m, Number(n.slice(head.length)) || 0), 0);
  return `${head}${String(max + 1).padStart(4, "0")}`;
}
