import "server-only";
import { newId, writeDB } from "../db";
import { syncStock } from "../erp";
import type { DB, Stocktake } from "../types";
import { logMovement, requireInt, requireStockSku, requireWarehouse, stockRow } from "./ledger";
import { nextNumber, stocktakesOf } from "./store";

// Stocktake (stock opname) sessions: open for one warehouse (all or selected SKUs), count,
// review, then post every difference in one go. Posting sets on-hand to the counted
// quantity (difference against the current system on-hand, movement reason "opname").
// Uncounted lines are skipped. A count below the reserved quantity refuses the whole post.

function find(db: DB, id: string) {
  const st = stocktakesOf(db).find((s) => s.id === id);
  if (!st) throw new Error("Sesi stock opname tidak ditemukan");
  return st;
}

function open(db: DB, id: string) {
  const st = find(db, id);
  if (st.status !== "counting") throw new Error("Sesi ini sudah diposting atau dibatalkan");
  return st;
}

export function createStocktake(input: { warehouseId: string; skus?: string[]; note?: string }) {
  return writeDB((db) => {
    requireWarehouse(db, input.warehouseId);
    const skus = input.skus?.length ? [...new Set(input.skus)] : db.products.filter((p) => !p.bundle?.length).map((p) => p.sku);
    for (const s of skus) requireStockSku(db, s);
    if (!skus.length) throw new Error("Tidak ada SKU untuk dihitung");
    const list = stocktakesOf(db);
    const st: Stocktake = {
      id: newId("so"),
      number: nextNumber(list.map((s) => s.number), "SO"),
      warehouseId: input.warehouseId,
      status: "counting",
      createdAt: new Date().toISOString(),
      postedAt: null,
      note: (input.note ?? "").trim(),
      lines: skus.map((sku) => ({ sku, snapshot: db.stock.find((r) => r.sku === sku && r.warehouseId === input.warehouseId)?.onHand ?? 0, counted: null })),
    };
    list.push(st);
    return st;
  });
}

/** Save counted quantities; null clears a count. */
export function saveCounts(id: string, counts: Record<string, number | null>) {
  writeDB((db) => {
    const st = open(db, id);
    for (const [sku, n] of Object.entries(counts)) {
      const line = st.lines.find((l) => l.sku === sku);
      if (!line) throw new Error(`${sku} tidak ada di sesi ini`);
      line.counted = n === null ? null : requireInt(n, 0, `Hitungan ${sku}`);
    }
  });
}

/** Resolve a scanned code to a SKU (exact SKU or barcode, case-insensitive). */
export function resolveCode(db: DB, code: string) {
  const c = code.trim().toUpperCase();
  return db.products.find((p) => p.sku.toUpperCase() === c || (p.barcode && p.barcode.toUpperCase() === c)) ?? null;
}

/** Add `qty` to the count of the scanned SKU; a SKU outside the session is added to it. */
export function scanCount(id: string, code: string, qty = 1) {
  return writeDB((db) => {
    const st = open(db, id);
    requireInt(qty, 1, "Jumlah scan");
    const p = resolveCode(db, code);
    if (!p) throw new Error(`Kode "${code.trim()}" tidak cocok dengan SKU atau barcode mana pun`);
    requireStockSku(db, p.sku);
    let line = st.lines.find((l) => l.sku === p.sku);
    if (!line) {
      line = { sku: p.sku, snapshot: db.stock.find((r) => r.sku === p.sku && r.warehouseId === st.warehouseId)?.onHand ?? 0, counted: null };
      st.lines.push(line);
    }
    line.counted = (line.counted ?? 0) + qty;
    return { sku: p.sku, name: p.name, counted: line.counted };
  });
}

export type StocktakeDiff = { sku: string; system: number; reserved: number; counted: number; delta: number };

/** Differences against the current system stock, for review before posting. */
export function stocktakeDiffs(db: DB, st: Stocktake): StocktakeDiff[] {
  return st.lines
    .filter((l) => l.counted !== null)
    .map((l) => {
      const r = db.stock.find((x) => x.sku === l.sku && x.warehouseId === st.warehouseId);
      const system = r?.onHand ?? 0;
      return { sku: l.sku, system, reserved: r?.reserved ?? 0, counted: l.counted!, delta: l.counted! - system };
    });
}

export async function postStocktake(id: string) {
  const changed = writeDB((db) => {
    const st = open(db, id);
    const diffs = stocktakeDiffs(db, st);
    if (!diffs.length) throw new Error("Belum ada SKU yang dihitung");
    const below = diffs.filter((d) => d.counted < d.reserved);
    if (below.length) {
      throw new Error(`Hitungan di bawah stok yang sudah dipesan: ${below.map((d) => `${d.sku} (hitung ${d.counted}, dipesan ${d.reserved})`).join(", ")}. Periksa ulang atau proses pesanannya dulu.`);
    }
    const at = new Date().toISOString();
    const skus: string[] = [];
    for (const d of diffs) {
      if (d.delta === 0) continue;
      stockRow(db, d.sku, st.warehouseId).onHand += d.delta;
      logMovement(db, { sku: d.sku, warehouseId: st.warehouseId, delta: d.delta, reason: "opname", note: `Stock opname ${st.number}` }, at);
      skus.push(d.sku);
    }
    st.status = "posted";
    st.postedAt = at;
    return skus;
  });
  if (changed.length) await syncStock(changed);
  return changed.length;
}

export function cancelStocktake(id: string) {
  writeDB((db) => {
    open(db, id).status = "cancelled";
  });
}
