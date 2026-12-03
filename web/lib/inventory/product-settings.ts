import "server-only";
import { writeDB } from "../db";
import { syncStock } from "../erp";
import type { BarcodeType } from "../types";
import { DEFAULT_BARCODE_PREFIX, generateEan13, validateBarcode } from "./barcodes";
import { findLot, listLots, openingLots } from "./lots";
import { setRulesIn } from "./reorder";
import { baseUnitOf, cleanPurchaseUnits } from "./uom";

// Per-product inventory settings: purchase units, lot tracking, barcode, reorder rules, expired marks.

function product(db: Parameters<typeof setRulesIn>[0], sku: string) {
  const p = db.products.find((x) => x.sku === sku);
  if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
  return p;
}

export function setPurchaseUnits(sku: string, input: { unit: string; units: { name: string; factor: number }[] }) {
  return writeDB((db) => {
    const p = product(db, sku);
    if (p.bundle?.length) throw new Error("Bundle tidak dibeli dari pemasok");
    const unit = input.unit.trim().toLowerCase() || "pcs";
    if (unit.length > 20) throw new Error("Nama satuan dasar maksimal 20 karakter");
    const units = cleanPurchaseUnits(input.units, unit);
    if (unit === "pcs") delete p.unit;
    else p.unit = unit;
    if (units.length) p.purchaseUnits = units;
    else delete p.purchaseUnits;
    return { unit: baseUnitOf(p), units: units.length };
  });
}

/** Switch lot tracking. On: stock already on hand goes to an opening lot without a date. Off: lots are dropped (stock stays). */
export function setTrackLots(sku: string, on: boolean) {
  return writeDB((db) => {
    const p = product(db, sku);
    if (p.bundle?.length || p.dropship) throw new Error(`${sku} tidak punya stok sendiri untuk dilacak per batch`);
    if (on === !!p.trackLots) return on;
    if (on) {
      p.trackLots = true;
      openingLots(db, sku);
    } else {
      delete p.trackLots;
      if (db.lots) db.lots = db.lots.filter((l) => l.sku !== sku);
    }
    return on;
  });
}

export function setBarcode(sku: string, raw: string, type?: BarcodeType | "") {
  return writeDB((db) => {
    const p = product(db, sku);
    if (!raw.trim()) {
      delete p.barcode;
      delete p.barcodeType;
      return null;
    }
    const v = validateBarcode(raw, type);
    const dup = db.products.find((x) => x.sku !== sku && x.barcode && x.barcode.toUpperCase() === v.code.toUpperCase());
    if (dup) throw new Error(`Barcode ${v.code} sudah dipakai ${dup.sku}`);
    p.barcode = v.code;
    if (type) p.barcodeType = v.type;
    else delete p.barcodeType;
    return v;
  });
}

/** Internal EAN-13 (prefix from settings) for products without a barcode; `skus` limits it to those. */
export function generateMissingBarcodes(skus?: string[]) {
  return writeDB((db) => {
    const prefix = db.settings.barcodePrefix || DEFAULT_BARCODE_PREFIX;
    const used = new Set(db.products.map((p) => p.barcode).filter((b): b is string => !!b));
    let n = 0;
    for (const p of db.products) {
      if (p.barcode || (skus && !skus.includes(p.sku))) continue;
      const code = generateEan13(prefix, used);
      used.add(code);
      p.barcode = code;
      delete p.barcodeType;
      n++;
    }
    return n;
  });
}

export function setBarcodePrefix(prefix: string) {
  writeDB((db) => {
    const v = prefix.trim();
    generateEan13(v || DEFAULT_BARCODE_PREFIX, []);
    if (!v || v === DEFAULT_BARCODE_PREFIX) delete db.settings.barcodePrefix;
    else db.settings.barcodePrefix = v;
  });
}

export function saveReorderRules(rows: { sku: string; warehouseId: string; min: number | null; max: number | null }[]) {
  return writeDB((db) => {
    const bySku = new Map<string, typeof rows>();
    for (const r of rows) bySku.set(r.sku, [...(bySku.get(r.sku) ?? []), r]);
    let n = 0;
    for (const [sku, list] of bySku) {
      // Warehouses not in the form keep their rule.
      const kept = (db.reorderRules ?? []).filter((r) => r.sku === sku && !list.some((x) => x.warehouseId === r.warehouseId)).map((r) => ({ warehouseId: r.warehouseId, min: r.min as number | null, max: r.max as number | null }));
      n += setRulesIn(db, sku, [...kept, ...list]);
    }
    return n;
  });
}

/** Mark a lot expired before its date (recall, damage) or clear the mark. Expired stock leaves the marketplace push. */
export async function markLotExpired(sku: string, warehouseId: string, lotNo: string, expired: boolean) {
  writeDB((db) => {
    const lot = findLot(db, sku, warehouseId, lotNo);
    if (!lot) throw new Error(`Lot ${lotNo} ${sku} tidak ditemukan`);
    // The mark follows the lot number in every warehouse: it describes the batch, not the shelf.
    for (const l of listLots(db)) if (l.sku === sku && l.lotNo === lot.lotNo) {
      if (expired) l.expiredAt ??= new Date().toISOString();
      else delete l.expiredAt;
    }
  });
  await syncStock([sku]);
}
