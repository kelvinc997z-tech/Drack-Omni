import "server-only";
import { writeDB } from "../db";
import { BIN_PATTERN, normalizeBin } from "./bins";
import { requireStockSku, requireWarehouse } from "./ledger";
import { binsOf } from "./store";

/** Set (or clear with "") bin codes for many SKUs in one warehouse. Returns how many changed. */
export function setBins(warehouseId: string, codes: Record<string, string>) {
  return writeDB((db) => {
    requireWarehouse(db, warehouseId);
    const bins = binsOf(db);
    let changed = 0;
    for (const [sku, raw] of Object.entries(codes)) {
      requireStockSku(db, sku);
      const code = normalizeBin(raw);
      if (code && !BIN_PATTERN.test(code)) throw new Error(`Kode rak "${raw}" untuk ${sku} tidak valid. Contoh: A-01-03`);
      const i = bins.findIndex((b) => b.sku === sku && b.warehouseId === warehouseId);
      if (!code) {
        if (i >= 0) { bins.splice(i, 1); changed++; }
      } else if (i < 0) {
        bins.push({ sku, warehouseId, code });
        changed++;
      } else if (bins[i].code !== code) {
        bins[i].code = code;
        changed++;
      }
    }
    return changed;
  });
}
