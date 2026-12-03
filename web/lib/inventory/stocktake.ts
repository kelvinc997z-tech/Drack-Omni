import "server-only";
import { newId, writeDB } from "../db";
import { syncStock } from "../erp";
import type { DB, Stocktake, StocktakeLine } from "../types";
import { matchBarcode, parseGs1 } from "./barcodes";
import { addToLot, cleanExpiry, cleanLotNo, findLot, isTracked, lotsFor, manualLotNo, takeFefo } from "./lots";
import { logMovement, requireInt, requireStockSku, requireWarehouse, stockRow } from "./ledger";
import { nextNumber, stocktakesOf } from "./store";

// Stocktake (stock opname) sessions: open for one warehouse (all or selected SKUs), count,
// review, then post every difference in one go. Posting sets on-hand to the counted
// quantity (difference against the current system on-hand, movement reason "opname").
// Uncounted lines are skipped. A count below the reserved quantity refuses the whole post.
// Lot-tracked SKUs are counted per lot (line.lots); the line's count is the sum, with uncounted lots
// taken at their snapshot, and posting sets each counted lot to its count (lib/inventory/lots.ts).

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
      lines: skus.map((sku) => newLine(db, sku, input.warehouseId)),
    };
    list.push(st);
    return st;
  });
}

function newLine(db: DB, sku: string, warehouseId: string): StocktakeLine {
  const line: StocktakeLine = { sku, snapshot: db.stock.find((r) => r.sku === sku && r.warehouseId === warehouseId)?.onHand ?? 0, counted: null };
  if (isTracked(db, sku)) line.lots = lotsFor(db, sku, warehouseId).map((l) => ({ lotNo: l.lotNo, expiry: l.expiry, snapshot: l.qty, counted: null }));
  return line;
}

/** Line count of a lot-counted line: Σ (lot count, else lot snapshot) once any lot is counted. */
function deriveCount(line: StocktakeLine) {
  if (!line.lots) return;
  line.counted = line.lots.some((l) => l.counted !== null) ? line.lots.reduce((a, l) => a + (l.counted ?? l.snapshot), 0) : null;
}

/** Lot entry of a line, added when a lot not in the snapshot turns up during the count. */
function lotEntry(db: DB, st: Stocktake, line: StocktakeLine, lotNo: string, expiry?: string | null) {
  const no = cleanLotNo(lotNo);
  line.lots ??= [];
  let e = line.lots.find((l) => l.lotNo === no);
  if (!e) {
    const known = findLot(db, line.sku, st.warehouseId, no) ?? (db.lots ?? []).find((l) => l.sku === line.sku && l.lotNo === no);
    e = { lotNo: no, expiry: known?.expiry ?? cleanExpiry(expiry ?? ""), snapshot: findLot(db, line.sku, st.warehouseId, no)?.qty ?? 0, counted: null };
    line.lots.push(e);
  }
  return e;
}

/** Save counted quantities; null clears a count. Keys: SKU, or `SKU@LOT` for lot-tracked SKUs. */
export function saveCounts(id: string, counts: Record<string, number | null>) {
  writeDB((db) => {
    const st = open(db, id);
    for (const [key, n] of Object.entries(counts)) {
      const [sku, lotNo] = key.split("@");
      const line = st.lines.find((l) => l.sku === sku);
      if (!line) throw new Error(`${sku} tidak ada di sesi ini`);
      if (lotNo !== undefined) {
        const e = (line.lots ?? []).find((l) => l.lotNo === lotNo);
        if (!e) throw new Error(`Lot ${lotNo} ${sku} tidak ada di sesi ini`);
        e.counted = n === null ? null : requireInt(n, 0, `Hitungan ${sku} lot ${lotNo}`);
        deriveCount(line);
        continue;
      }
      // A total for a lot-tracked SKU (no lot counted) is allowed: posting books the surplus into a
      // MANUAL lot and takes a shortage FEFO, like a manual "set" adjustment.
      if (line.lots?.some((e) => e.counted !== null)) {
        if (n === null) continue;
        throw new Error(`${sku} sudah dihitung per lot: ubah hitungan lotnya`);
      }
      line.counted = n === null ? null : requireInt(n, 0, `Hitungan ${sku}`);
    }
  });
}

/** Add a lot found on the shelf that the session did not list (count starts at 0). */
export function addStocktakeLot(id: string, sku: string, lotNo: string, expiry: string | null) {
  writeDB((db) => {
    const st = open(db, id);
    if (!isTracked(db, sku)) throw new Error(`${sku} tidak dilacak per batch`);
    let line = st.lines.find((l) => l.sku === sku);
    if (!line) {
      line = newLine(db, sku, st.warehouseId);
      st.lines.push(line);
    }
    lotEntry(db, st, line, lotNo, expiry).counted ??= 0;
    deriveCount(line);
  });
}

/** Resolve a scanned code to a SKU: exact SKU, barcode (EAN/UPC/GTIN-14 equivalents) or GS1-128 with AI 01. */
export function resolveCode(db: DB, code: string) {
  const c = code.trim().toUpperCase();
  return db.products.find((p) => p.sku.toUpperCase() === c) ?? matchBarcode(db.products, code);
}

/**
 * Add `qty` to the count of the scanned SKU; a SKU outside the session is added to it. A GS1-128 scan
 * with a lot (AI 10) counts that lot; AI 30 (count) sets the quantity when no qty was typed.
 */
export function scanCount(id: string, code: string, qty = 1) {
  return writeDB((db) => {
    const st = open(db, id);
    requireInt(qty, 1, "Jumlah scan");
    const p = resolveCode(db, code);
    if (!p) throw new Error(`Kode "${code.trim()}" tidak cocok dengan SKU atau barcode mana pun`);
    requireStockSku(db, p.sku);
    let line = st.lines.find((l) => l.sku === p.sku);
    if (!line) {
      line = newLine(db, p.sku, st.warehouseId);
      st.lines.push(line);
    }
    const gs1 = parseGs1(code);
    if (isTracked(db, p.sku)) {
      if (!gs1?.lot) throw new Error(`${p.sku} dilacak per batch: scan label GS1 yang memuat lot, atau isi hitungan per lot di tabel`);
      const e = lotEntry(db, st, line, gs1.lot, gs1.expiry);
      e.counted = (e.counted ?? 0) + (qty === 1 && gs1.count ? gs1.count : qty);
      deriveCount(line);
      return { sku: p.sku, name: p.name, counted: line.counted ?? 0, lotNo: e.lotNo };
    }
    line.counted = (line.counted ?? 0) + (qty === 1 && gs1?.count ? gs1.count : qty);
    return { sku: p.sku, name: p.name, counted: line.counted, lotNo: undefined as string | undefined };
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
      if (l.lots?.some((e) => e.counted !== null) && isTracked(db, l.sku)) {
        // Per lot against the live lot quantity; uncounted lots stay as they are.
        const delta = l.lots.reduce((a, e) => a + (e.counted === null ? 0 : e.counted - (findLot(db, l.sku, st.warehouseId, e.lotNo)?.qty ?? 0)), 0);
        return { sku: l.sku, system, reserved: r?.reserved ?? 0, counted: system + delta, delta };
      }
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
      const line = st.lines.find((l) => l.sku === d.sku)!;
      if (isTracked(db, d.sku) && !line.lots?.some((e) => e.counted !== null)) {
        if (d.delta > 0) addToLot(db, { sku: d.sku, warehouseId: st.warehouseId, lotNo: manualLotNo(new Date(at)), expiry: null, qty: d.delta, at });
        else if (d.delta < 0) takeFefo(db, d.sku, st.warehouseId, -d.delta);
      } else if (line.lots && isTracked(db, d.sku)) {
        for (const e of line.lots) {
          if (e.counted === null) continue;
          const lot = findLot(db, d.sku, st.warehouseId, e.lotNo);
          if (lot) lot.qty = e.counted;
          else addToLot(db, { sku: d.sku, warehouseId: st.warehouseId, lotNo: e.lotNo, expiry: e.expiry, qty: e.counted, at });
        }
        if (db.lots) db.lots = db.lots.filter((x) => x.qty > 0);
      }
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
