import "server-only";
import { newId } from "../db";
import type { DB, StockMovement, StockRow } from "../types";

/** Stock row for sku × warehouse, created on first use. */
export function stockRow(db: DB, sku: string, warehouseId: string): StockRow {
  let r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  if (!r) {
    r = { sku, warehouseId, onHand: 0, reserved: 0 };
    db.stock.push(r);
  }
  return r;
}

export function logMovement(db: DB, m: Omit<StockMovement, "id" | "at">, at = new Date().toISOString()) {
  db.movements.push({ id: newId("mv"), at, ...m });
}

export function requireWarehouse(db: DB, warehouseId: string) {
  const w = db.warehouses.find((x) => x.id === warehouseId);
  if (!w) throw new Error(`Gudang "${warehouseId}" tidak ditemukan`);
  return w;
}

/** A product that holds stock (exists and is not a bundle). */
export function requireStockSku(db: DB, sku: string) {
  const p = db.products.find((x) => x.sku === sku);
  if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
  if (p.bundle?.length) throw new Error(`${sku} adalah bundle dan tidak punya stok sendiri`);
  return p;
}

export function requireInt(n: number, min: number, what: string) {
  if (!Number.isSafeInteger(n) || n < min) throw new Error(`${what} tidak valid`);
  return n;
}

/** Bundle cost (HPP) follows its components: sum of component cost × qty. */
export function refreshBundleCosts(db: DB) {
  for (const p of db.products) {
    if (!p.bundle?.length) continue;
    p.cost = p.bundle.reduce((a, c) => a + (db.products.find((x) => x.sku === c.sku)?.cost ?? 0) * c.qty, 0);
  }
}
