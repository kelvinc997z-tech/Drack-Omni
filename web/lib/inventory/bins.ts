import type { DB } from "../types";

// Rack/bin locations per SKU per warehouse. Pure helpers, used by the inventory
// pages and by picking lists to walk the shelves in order.

/** Bin code format: 1–5 dash-separated groups of letters/digits, e.g. A-01-03. */
export const BIN_PATTERN = /^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){0,4}$/;

export function normalizeBin(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "-");
}

/** Bin code of `sku` in `warehouseId`, or null when no location is assigned. */
export function binOf(db: DB, sku: string, warehouseId: string): string | null {
  return db.bins?.find((b) => b.sku === sku && b.warehouseId === warehouseId)?.code ?? null;
}

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Natural order of bin codes (A-2 before A-10); items without a bin go last. */
export function compareBins(a: string | null, b: string | null) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return collator.compare(a, b);
}

/** Sort items for picking in `warehouseId` by bin, then SKU. Returns a new array. */
export function sortByBin<T>(db: DB, warehouseId: string, items: T[], skuOf: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, sku: skuOf(item), bin: binOf(db, skuOf(item), warehouseId) }))
    .sort((x, y) => compareBins(x.bin, y.bin) || collator.compare(x.sku, y.sku))
    .map((x) => x.item);
}
