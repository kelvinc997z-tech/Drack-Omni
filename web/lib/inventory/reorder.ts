import type { DB, ReorderRule } from "../types";
import { expiredQty } from "./lots";
import { defaultPurchaseUnit, roundUpToPack } from "./uom";

// Min/max reorder rules per SKU per warehouse (pure). For each rule:
//   position = available (on hand − reserved − expired, that warehouse) + incoming (open POs to that warehouse)
//   need     = max − position     when position < min, else 0
// The SKU's rule quantity is the sum over its warehouses, then raised to the preferred supplier's minimum
// order (price list minQty) and rounded up to whole packs of the default purchase unit:
//   qty = roundUpToPack(max(Σ need, moq), packFactor)                 (0 stays 0)
// Restock suggestions use this quantity for SKUs that have rules ("Aturan min/max") and the sales
// forecast for the rest ("Ramalan penjualan"); both numbers are kept so the page can show them side by side.

export const reorderRulesOf = (db: DB): ReorderRule[] => (db.reorderRules ??= []);
export const listRules = (db: DB): ReorderRule[] => db.reorderRules ?? [];
export const rulesFor = (db: DB, sku: string) => listRules(db).filter((r) => r.sku === sku);

export function validateRule(min: number, max: number) {
  if (!Number.isSafeInteger(min) || min < 0) throw new Error("Minimum harus angka bulat ≥ 0");
  if (!Number.isSafeInteger(max) || max < 1) throw new Error("Maksimum harus angka bulat ≥ 1");
  if (max < min) throw new Error("Maksimum tidak boleh lebih kecil dari minimum");
}

/** Pure rule math for one warehouse. */
export function ruleNeed(rule: Pick<ReorderRule, "min" | "max">, available: number, incoming: number) {
  const position = available + incoming;
  return position < rule.min ? rule.max - position : 0;
}

/** Order quantity after MOQ and pack rounding. */
export function applyMoqAndPack(need: number, moq: number | undefined, packFactor: number | undefined) {
  if (need <= 0) return 0;
  return roundUpToPack(Math.max(need, moq ?? 0), packFactor ?? 1);
}

export type RuleSuggestion = {
  qty: number;
  need: number;
  moq: number | null;
  pack: { name: string; factor: number } | null;
  perWarehouse: { warehouseId: string; min: number; max: number; available: number; incoming: number; need: number }[];
};

export function ruleSuggestion(db: DB, sku: string, supplierId: string | null): RuleSuggestion | null {
  const rules = rulesFor(db, sku);
  if (!rules.length) return null;
  const perWarehouse = rules.map((r) => {
    const row = db.stock.find((s) => s.sku === sku && s.warehouseId === r.warehouseId);
    const available = Math.max(0, (row?.onHand ?? 0) - (row?.reserved ?? 0) - expiredQty(db, sku, r.warehouseId));
    let incoming = 0;
    for (const po of db.purchaseOrders ?? []) {
      if ((po.status !== "ordered" && po.status !== "partial") || po.warehouseId !== r.warehouseId || po.dropship) continue;
      for (const l of po.lines) if (l.sku === sku) incoming += Math.max(0, l.qty - l.receivedQty);
    }
    return { warehouseId: r.warehouseId, min: r.min, max: r.max, available, incoming, need: ruleNeed(r, available, incoming) };
  });
  const need = perWarehouse.reduce((a, w) => a + w.need, 0);
  const moq = supplierId ? (db.suppliers ?? []).find((s) => s.id === supplierId)?.prices?.find((p) => p.sku === sku)?.minQty ?? null : null;
  const pack = defaultPurchaseUnit(db.products.find((p) => p.sku === sku));
  return { qty: applyMoqAndPack(need, moq ?? undefined, pack?.factor), need, moq, pack, perWarehouse };
}

/** Replace the rules of one SKU (rows with both fields empty are dropped). */
export function setRulesIn(db: DB, sku: string, rows: { warehouseId: string; min: number | null; max: number | null }[]) {
  const p = db.products.find((x) => x.sku === sku);
  if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
  if (p.bundle?.length || p.dropship) throw new Error(`${sku} tidak punya stok sendiri, jadi tidak perlu aturan min/max`);
  const keep = listRules(db).filter((r) => r.sku !== sku);
  const next: ReorderRule[] = [];
  for (const r of rows) {
    if (r.min === null && r.max === null) continue;
    if (!db.warehouses.some((w) => w.id === r.warehouseId)) throw new Error("Gudang tidak ditemukan");
    if (r.min === null || r.max === null) throw new Error(`${sku}: isi minimum dan maksimum, atau kosongkan keduanya`);
    validateRule(r.min, r.max);
    next.push({ sku, warehouseId: r.warehouseId, min: r.min, max: r.max });
  }
  db.reorderRules = [...keep, ...next];
  return next.length;
}
