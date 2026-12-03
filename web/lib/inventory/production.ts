import "server-only";
import { newId, writeDB } from "../db";
import { syncStock } from "../erp";
import type { BundleComponent, Bom, DB, ProductionOrder } from "../types";
import { logMovement, refreshBundleCosts, requireInt, requireStockSku, requireWarehouse, stockRow } from "./ledger";
import { addToLot, cleanExpiry, cleanLotNo, expiredQty, isTracked, takeFefo } from "./lots";
import { weightedCost } from "./purchasing";
import { nextNumber } from "./store";

// Simple production (bill of materials). A BoM says which component SKUs, and how many of each, make one
// unit of a finished SKU, plus an extra cost per unit (labour, packaging). A production order consumes
// the components from one warehouse and puts real finished stock into it:
//   unit cost (HPP of the run) = Σ component HPP × qty per unit + extra cost
//   finished HPP               = moving average of the stock already on hand and this run (as receiving)
//   max producible             = min over components of floor(available / qty per unit)
// Components of lot-tracked SKUs are taken FEFO from sellable lots; a lot-tracked finished SKU needs a
// lot number and expiry. Movements: reason "production" (− per component, + finished).
//
// Not the same as a bundle: a bundle is sold together and its stock is computed from its components on
// every sale; a production run physically assembles the goods once and the finished SKU holds real stock.

export const bomsOf = (db: DB): Bom[] => (db.boms ??= []);
export const listBoms = (db: DB): Bom[] => db.boms ?? [];
export const productionsOf = (db: DB): ProductionOrder[] => (db.productions ??= []);
export const listProductions = (db: DB): ProductionOrder[] => db.productions ?? [];
export const bomFor = (db: DB, sku: string) => listBoms(db).find((b) => b.sku === sku) ?? null;

const free = (db: DB, sku: string, warehouseId: string) => {
  const r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  return Math.max(0, (r?.onHand ?? 0) - (r?.reserved ?? 0) - expiredQty(db, sku, warehouseId));
};

/** Unit cost of one finished unit at current component HPP. */
export function bomUnitCost(db: DB, bom: Pick<Bom, "components" | "extraCost">) {
  return Math.round(bom.components.reduce((a, c) => a + (db.products.find((p) => p.sku === c.sku)?.cost ?? 0) * c.qty, 0) + bom.extraCost);
}

/** Availability of each component in a warehouse and how many finished units it allows. */
export function bomAvailability(db: DB, bom: Pick<Bom, "components">, warehouseId: string, qty = 1) {
  const lines = bom.components.map((c) => {
    const available = free(db, c.sku, warehouseId);
    return { sku: c.sku, perUnit: c.qty, need: c.qty * qty, available, enough: available >= c.qty * qty, makes: Math.floor(available / c.qty) };
  });
  return { lines, maxProducible: lines.length ? Math.min(...lines.map((l) => l.makes)) : 0 };
}

function cleanComponents(db: DB, sku: string, components: BundleComponent[]) {
  if (!components.length) throw new Error("Resep butuh minimal satu bahan");
  const seen = new Set<string>();
  for (const c of components) {
    requireInt(c.qty, 1, `Jumlah bahan ${c.sku}`);
    if (c.sku === sku) throw new Error("Produk jadi tidak boleh menjadi bahannya sendiri");
    if (seen.has(c.sku)) throw new Error(`Bahan ${c.sku} tercantum dua kali`);
    seen.add(c.sku);
    const p = requireStockSku(db, c.sku);
    if (p.dropship) throw new Error(`${c.sku} dikirim dropship oleh pemasok, tidak bisa jadi bahan`);
  }
  return components.map((c) => ({ sku: c.sku, qty: c.qty }));
}

/** Create or replace the BoM of a finished SKU. */
export function saveBom(input: { sku: string; components: BundleComponent[]; extraCost: number; note: string }) {
  return writeDB((db) => {
    const p = requireStockSku(db, input.sku);
    if (p.dropship) throw new Error(`${input.sku} dikirim dropship, tidak diproduksi sendiri`);
    const components = cleanComponents(db, input.sku, input.components);
    // A component that is itself produced from this SKU would loop.
    for (const c of components) if (bomFor(db, c.sku)?.components.some((x) => x.sku === input.sku)) throw new Error(`${c.sku} dibuat dari ${input.sku}; resep tidak boleh berputar`);
    requireInt(input.extraCost, 0, "Biaya tambahan");
    if (input.note.length > 200) throw new Error("Catatan maksimal 200 karakter");
    const list = bomsOf(db);
    const existing = list.find((b) => b.sku === input.sku);
    const fields = { components, extraCost: input.extraCost, note: input.note.trim(), updatedAt: new Date().toISOString() };
    if (existing) return Object.assign(existing, fields);
    const bom: Bom = { id: newId("bom"), sku: input.sku, ...fields };
    list.push(bom);
    return bom;
  });
}

export function deleteBom(id: string) {
  writeDB((db) => {
    if (listProductions(db).some((m) => m.bomId === id && m.status === "draft")) throw new Error("Masih ada order produksi draft dengan resep ini");
    db.boms = listBoms(db).filter((b) => b.id !== id);
  });
}

export function createProduction(input: { bomId: string; qty: number; warehouseId: string; note?: string }, author: string) {
  return writeDB((db) => {
    const bom = listBoms(db).find((b) => b.id === input.bomId);
    if (!bom) throw new Error("Resep tidak ditemukan");
    requireWarehouse(db, input.warehouseId);
    requireInt(input.qty, 1, "Jumlah produksi");
    if (input.qty > 100_000) throw new Error("Jumlah produksi terlalu besar");
    const list = productionsOf(db);
    const mo: ProductionOrder = { id: newId("mo"), number: nextNumber(list.map((m) => m.number), "PRD"), bomId: bom.id, sku: bom.sku, qty: input.qty, warehouseId: input.warehouseId, status: "draft", createdAt: new Date().toISOString(), createdBy: author, note: (input.note ?? "").trim() };
    list.push(mo);
    return mo;
  });
}

export function cancelProduction(id: string) {
  writeDB((db) => {
    const mo = listProductions(db).find((m) => m.id === id);
    if (!mo) throw new Error("Order produksi tidak ditemukan");
    if (mo.status !== "draft") throw new Error("Hanya order produksi draft yang bisa dibatalkan");
    mo.status = "cancelled";
  });
}

/**
 * Run a draft production order: check every component, consume them, add the finished stock and update
 * its HPP. All or nothing.
 */
export async function completeProduction(id: string, input: { lotNo?: string; expiry?: string | null } = {}) {
  const skus = writeDB((db) => {
    const mo = listProductions(db).find((m) => m.id === id);
    if (!mo) throw new Error("Order produksi tidak ditemukan");
    if (mo.status !== "draft") throw new Error("Order produksi ini sudah selesai atau dibatalkan");
    const bom = listBoms(db).find((b) => b.id === mo.bomId);
    if (!bom) throw new Error("Resep order ini sudah dihapus");
    const finished = requireStockSku(db, mo.sku);
    const avail = bomAvailability(db, bom, mo.warehouseId, mo.qty);
    const short = avail.lines.filter((l) => !l.enough);
    if (short.length) throw new Error(`Bahan kurang di gudang: ${short.map((l) => `${l.sku} (ada ${l.available}, perlu ${l.need})`).join(", ")}`);
    let lot: { lotNo: string; expiry: string | null } | null = null;
    if (isTracked(db, mo.sku)) lot = { lotNo: cleanLotNo(input.lotNo ?? ""), expiry: cleanExpiry(input.expiry ?? "") };
    const at = new Date().toISOString();
    const unitCost = bomUnitCost(db, bom);
    const consumed: NonNullable<ProductionOrder["consumed"]> = [];
    for (const c of bom.components) {
      const qty = c.qty * mo.qty;
      const p = db.products.find((x) => x.sku === c.sku)!;
      stockRow(db, c.sku, mo.warehouseId).onHand -= qty;
      const picks = isTracked(db, c.sku) ? takeFefo(db, c.sku, mo.warehouseId, qty, undefined, { sellableOnly: true }).picks : [];
      consumed.push({ sku: c.sku, qty, unitCost: p.cost, ...(picks.length ? { lots: picks.map((x) => ({ lotNo: x.lotNo, qty: x.qty })) } : {}) });
      logMovement(db, { sku: c.sku, warehouseId: mo.warehouseId, delta: -qty, reason: "production", note: `Bahan ${mo.number} → ${mo.sku}${picks.length ? ` (lot ${picks.map((x) => `${x.lotNo}×${x.qty}`).join(", ")})` : ""}`, ...(picks.length ? { lotNo: picks.map((x) => x.lotNo).join(", ") } : {}) }, at);
    }
    const before = db.stock.filter((s) => s.sku === mo.sku).reduce((a, s) => a + s.onHand, 0);
    finished.cost = weightedCost(before, finished.cost, mo.qty, unitCost);
    stockRow(db, mo.sku, mo.warehouseId).onHand += mo.qty;
    if (lot) addToLot(db, { sku: mo.sku, warehouseId: mo.warehouseId, lotNo: lot.lotNo, expiry: lot.expiry, qty: mo.qty, at });
    logMovement(db, { sku: mo.sku, warehouseId: mo.warehouseId, delta: mo.qty, reason: "production", note: `Hasil ${mo.number} (HPP ${unitCost.toLocaleString("id-ID")}/unit)${lot ? ` lot ${lot.lotNo}` : ""}`, ...(lot ? { lotNo: lot.lotNo } : {}) }, at);
    Object.assign(mo, { status: "done", doneAt: at, unitCost, consumed, ...(lot ? { lotNo: lot.lotNo, expiry: lot.expiry } : {}) });
    refreshBundleCosts(db);
    return [mo.sku, ...bom.components.map((c) => c.sku)];
  });
  await syncStock(skus);
  return skus;
}
