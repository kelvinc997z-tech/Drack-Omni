import { binOf, compareBins } from "../inventory/bins";
import type { DB, PickWave } from "../types";

export const WAVE_ELIGIBLE = ["to_process", "ready_to_ship"] as const;

export type PickLine = {
  /** `warehouseId|sku` (or `warehouseId|?name` for unmapped items). */
  key: string;
  sku: string | null;
  name: string;
  qty: number;
  bin: string | null;
  orders: string[];
};
export type PickGroup = { warehouseId: string; warehouseName: string; lines: PickLine[] };

/** Shelf location of a SKU in a warehouse (bin locations are managed by the inventory module). */
export function binFor(db: DB, sku: string | null, warehouseId: string): string | null {
  return sku ? binOf(db, sku, warehouseId) : null;
}

/** Orders that may join a new wave: paid, not shipped, not already in an open wave. */
export function waveCandidates(db: DB) {
  const busy = new Set((db.waves ?? []).filter((w) => w.status === "open").flatMap((w) => w.orderIds));
  return db.orders.filter((o) => (WAVE_ELIGIBLE as readonly string[]).includes(o.status) && !busy.has(o.id));
}

/** Consolidated pick list: one line per warehouse + SKU, bins first in bin order, then by SKU. */
export function pickList(db: DB, orderIds: string[]): PickGroup[] {
  const groups = new Map<string, Map<string, PickLine>>();
  for (const id of orderIds) {
    const o = db.orders.find((x) => x.id === id);
    if (!o || o.status === "cancelled") continue;
    const g = groups.get(o.warehouseId) ?? new Map<string, PickLine>();
    groups.set(o.warehouseId, g);
    for (const it of o.items) {
      // Dropship lines ship from the supplier: nothing to pick (lib/inventory/dropship.ts).
      if (it.dropship) continue;
      const key = `${o.warehouseId}|${it.sku ?? `?${it.name}`}`;
      const cur = g.get(key) ?? {
        key,
        sku: it.sku,
        name: db.products.find((p) => p.sku === it.sku)?.name ?? it.name,
        qty: 0,
        bin: binFor(db, it.sku, o.warehouseId),
        orders: [],
      };
      cur.qty += it.qty;
      if (!cur.orders.includes(o.externalOrderId)) cur.orders.push(o.externalOrderId);
      g.set(key, cur);
    }
  }
  const byBin = (a: PickLine, b: PickLine) => compareBins(a.bin, b.bin) || (a.sku ?? `~${a.name}`).localeCompare(b.sku ?? `~${b.name}`);
  return [...groups.entries()]
    .map(([warehouseId, lines]) => ({ warehouseId, warehouseName: db.warehouses.find((w) => w.id === warehouseId)?.name ?? warehouseId, lines: [...lines.values()].sort(byBin) }))
    .sort((a, b) => a.warehouseName.localeCompare(b.warehouseName));
}

export function waveProgress(db: DB, w: PickWave) {
  const lines = pickList(db, w.orderIds).flatMap((g) => g.lines);
  const picked = lines.filter((l) => w.pickedLines.includes(l.key)).length;
  return { lines: lines.length, picked, units: lines.reduce((a, l) => a + l.qty, 0) };
}
